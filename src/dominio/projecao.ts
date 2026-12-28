// Projeção mês a mês pelo caixa (Q17, Q18, Q25, Q28, Q41, Q42).
// Funções puras: recebem os dados já carregados e devolvem números em centavos.

import { type Data, type Mes, dataNoMes, diasNoMes, mesDe, mesesEntre, somarMeses } from "./datas";
import { type Cartao, type Fatura, faturaDaCompra, faturasProjetadas } from "./faturas";
import { valorVigente, type Vigencia } from "./recorrencias";

export type TipoConta = "corrente" | "cartao" | "investimento";

export interface ContaP {
  id: string;
  tipo: TipoConta;
}

export interface LancamentoP {
  id: string;
  contaId: string;
  data: Data;
  valor: number; // centavos com sinal, do ponto de vista da conta
  natureza: "despesa" | "receita" | "transferencia";
  status: "previsto" | "confirmado";
  categoriaRaizId: string | null; // categoria de nível 1
  faturaId: string | null;
  transferenciaId: string | null;
}

export interface CategoriaRaizP {
  id: string;
  tipo: "despesa" | "receita" | "investimento";
  contaHabitualId: string | null; // Q42
}

export interface OrcamentoP {
  categoriaId: string;
  vigencias: Vigencia[];
}

export interface EntradaProjecao {
  hoje: Data;
  meses: number; // horizonte (Q23: 12)
  saldoCaixaHoje: number; // soma das contas correntes hoje (confirmados até hoje)
  contas: ContaP[];
  cartoes: Cartao[];
  faturas: Fatura[];
  lancamentos: LancamentoP[];
  categorias: CategoriaRaizP[];
  orcamentos: OrcamentoP[];
}

export interface CategoriaNoMes {
  categoriaId: string;
  orcado: number;
  realizado: number; // gasto confirmado no mês da compra (positivo = gastou)
  previsto: number; // gasto previsto (fixos, parcelas) no mês da compra
  restanteEstimado: number; // variáveis ainda não lançados, pelo orçamento
  media3m: number; // média do gasto nos 3 meses fechados anteriores
}

export interface MesProjetado {
  mes: Mes;
  receitas: number; // entradas nas correntes (sem resgates e transferências)
  despesasConta: number; // saídas diretas das correntes (débito, Pix, boleto)
  faturas: number; // faturas que vencem no mês
  variaveisEstimados: number; // restantes do orçamento que saem no caixa deste mês
  aportes: number; // realizado + restante do planejado
  sobra: number; // receitas − despesasConta − faturas − variaveisEstimados − aportes
  saldoFinal: number; // caixa projetado no fim do mês, partindo do saldo de hoje
  categorias: CategoriaNoMes[];
}

interface Contexto {
  tipoConta: Map<string, TipoConta>;
  tipoContraparte: Map<string, TipoConta>; // lançamento → tipo da outra perna
}

function contexto(e: EntradaProjecao): Contexto {
  const tipoConta = new Map(e.contas.map((c) => [c.id, c.tipo]));
  const pernas = Map.groupBy(
    e.lancamentos.filter((l) => l.transferenciaId),
    (l) => l.transferenciaId!,
  );
  const tipoContraparte = new Map<string, TipoConta>();
  for (const [, lista] of pernas) {
    for (const l of lista) {
      const outra = lista.find((x) => x.id !== l.id);
      const t = outra && tipoConta.get(outra.contaId);
      if (t) tipoContraparte.set(l.id, t);
    }
  }
  return { tipoConta, tipoContraparte };
}

/** Um fluxo de caixa ainda não refletido no saldo de hoje. */
function ehFuturo(l: LancamentoP, hoje: Data) {
  return l.status === "previsto" || l.data > hoje;
}

/** Gasto do lançamento numa categoria de despesa ou investimento (positivo = saiu dinheiro). */
function gastoDe(l: LancamentoP, ctx: Contexto): number {
  if (l.natureza === "despesa") return -l.valor;
  // aporte: perna da corrente, categoria Investimentos
  if (l.natureza === "transferencia" && l.categoriaRaizId && ctx.tipoConta.get(l.contaId) === "corrente") {
    return -l.valor;
  }
  return 0;
}

export function media3Meses(
  categoriaId: string,
  mes: Mes,
  lancamentos: LancamentoP[],
  ctx: Contexto,
): number {
  const de = somarMeses(mes, -3);
  const ate = somarMeses(mes, -1);
  let total = 0;
  for (const l of lancamentos) {
    if (l.categoriaRaizId !== categoriaId || l.status !== "confirmado") continue;
    const m = mesDe(l.data);
    if (m >= de && m <= ate) total += gastoDe(l, ctx);
  }
  return Math.round(total / 3);
}

/**
 * Distribui o restante do orçamento pelos dias que faltam do mês e devolve
 * em que mês de caixa cada parte sai (Q42): no próprio mês se a forma habitual
 * for conta corrente; pela fatura em que cairia, se for cartão.
 */
function distribuirRestante(
  restante: number,
  mes: Mes,
  hoje: Data,
  habitual: Cartao | null,
  faturas: Fatura[],
): Map<Mes, number> {
  const saida = new Map<Mes, number>();
  if (restante <= 0) return saida;
  if (!habitual) {
    saida.set(mes, restante);
    return saida;
  }
  const dias: Data[] = [];
  for (let d = 1; d <= diasNoMes(mes); d++) {
    const data = dataNoMes(mes, d);
    if (data > hoje) dias.push(data);
  }
  if (dias.length === 0) return saida;
  // reparte centavos sem perder arredondamento
  let distribuido = 0;
  dias.forEach((data, i) => {
    const parte = Math.round((restante * (i + 1)) / dias.length) - distribuido;
    distribuido += parte;
    const venc = mesDe(faturaDaCompra(data, habitual, faturas).dataVencimento);
    saida.set(venc, (saida.get(venc) ?? 0) + parte);
  });
  return saida;
}

export function projetar(e: EntradaProjecao): MesProjetado[] {
  const ctx = contexto(e);
  const mesAtual = mesDe(e.hoje);
  const meses = mesesEntre(mesAtual, somarMeses(mesAtual, e.meses - 1));
  const cartaoPorId = new Map(e.cartoes.map((c) => [c.id, c]));
  const orcamentoPorCat = new Map(e.orcamentos.map((o) => [o.categoriaId, o.vigencias]));

  // --- faturas: valor devido e o que ainda sai do caixa, pelo vencimento ---
  const projetadas = new Map(
    faturasProjetadas(
      e.faturas,
      e.lancamentos
        .filter((l) => l.faturaId)
        .map((l) => ({
          faturaId: l.faturaId!,
          valor: l.valor,
          ehPagamento: l.natureza === "transferencia",
        })),
      e.hoje,
    ).map((s) => [s.faturaId, s]),
  );
  const faturaDevidaNoMes = new Map<Mes, number>();
  const faturaAPagarNoMes = new Map<Mes, number>(); // fluxo futuro
  for (const f of e.faturas) {
    const s = projetadas.get(f.id)!;
    const mesVenc = mesDe(f.dataVencimento);
    if (mesVenc < mesAtual) continue;
    faturaDevidaNoMes.set(mesVenc, (faturaDevidaNoMes.get(mesVenc) ?? 0) + s.noCaixa);
    faturaAPagarNoMes.set(mesVenc, (faturaAPagarNoMes.get(mesVenc) ?? 0) + s.aPagar);
  }

  // --- fluxos nas contas correntes ---
  const receitas = new Map<Mes, number>();
  const despesasConta = new Map<Mes, number>();
  const aportesRealizados = new Map<Mes, number>();
  const fluxoFuturo = new Map<Mes, number>(); // tudo que mexe no caixa a partir de hoje, menos faturas
  const somar = (m: Map<Mes, number>, k: Mes, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  for (const l of e.lancamentos) {
    if (ctx.tipoConta.get(l.contaId) !== "corrente") continue;
    const mes = mesDe(l.data);
    const contraparte = ctx.tipoContraparte.get(l.id);
    if (l.natureza === "transferencia" && contraparte === "corrente") continue; // entre correntes: neutro
    if (l.natureza === "receita") somar(receitas, mes, l.valor);
    if (l.natureza === "despesa") somar(despesasConta, mes, -l.valor);
    if (l.natureza === "transferencia" && contraparte === "investimento" && l.valor < 0) {
      somar(aportesRealizados, mes, -l.valor);
    }
    if (ehFuturo(l, e.hoje)) {
      // mês atual absorve previstos atrasados
      somar(fluxoFuturo, mes < mesAtual ? mesAtual : mes, l.valor);
    }
  }

  // --- orçamento por categoria (mês da compra) e variáveis estimados ---
  const variaveisNoCaixa = new Map<Mes, number>();
  const aporteRestante = new Map<Mes, number>();
  const categoriasPorMes = new Map<Mes, CategoriaNoMes[]>();

  for (const mes of meses) {
    const lista: CategoriaNoMes[] = [];
    for (const cat of e.categorias) {
      if (cat.tipo === "receita") continue;
      let realizado = 0;
      let previsto = 0;
      for (const l of e.lancamentos) {
        if (l.categoriaRaizId !== cat.id || mesDe(l.data) !== mes) continue;
        const g = gastoDe(l, ctx);
        if (l.status === "confirmado") realizado += g;
        else previsto += g;
      }
      const orcado = valorVigente(orcamentoPorCat.get(cat.id) ?? [], mes) ?? 0;
      const lancado = Math.max(0, realizado + previsto);
      const restante = orcado > 0 ? Math.max(0, orcado - lancado) : 0;
      lista.push({
        categoriaId: cat.id,
        orcado,
        realizado,
        previsto,
        restanteEstimado: restante,
        media3m: media3Meses(cat.id, mes, e.lancamentos, ctx),
      });

      if (cat.tipo === "investimento") {
        somar(aporteRestante, mes, restante);
        continue;
      }
      const habitual = cat.contaHabitualId ? cartaoPorId.get(cat.contaHabitualId) ?? null : null;
      for (const [mesCaixa, v] of distribuirRestante(restante, mes, e.hoje, habitual, e.faturas)) {
        somar(variaveisNoCaixa, mesCaixa, v);
      }
    }
    categoriasPorMes.set(mes, lista);
  }

  // --- consolidação ---
  let saldo = e.saldoCaixaHoje;
  return meses.map((mes) => {
    const r = receitas.get(mes) ?? 0;
    const d = despesasConta.get(mes) ?? 0;
    const f = faturaDevidaNoMes.get(mes) ?? 0;
    const v = variaveisNoCaixa.get(mes) ?? 0;
    const aporteRest = aporteRestante.get(mes) ?? 0;
    const a = (aportesRealizados.get(mes) ?? 0) + aporteRest;
    saldo += (fluxoFuturo.get(mes) ?? 0) - (faturaAPagarNoMes.get(mes) ?? 0) - v - aporteRest;
    return {
      mes,
      receitas: r,
      despesasConta: d,
      faturas: f,
      variaveisEstimados: v,
      aportes: a,
      sobra: r - d - f - v - a,
      saldoFinal: saldo,
      categorias: categoriasPorMes.get(mes)!,
    };
  });
}
