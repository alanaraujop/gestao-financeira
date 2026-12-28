import "server-only";
import { io } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/server";
import { hojeSP } from "@/lib/dinheiro";
import { type Mes, mesDe, primeiroDia, somarMeses } from "@/dominio/datas";
import { type Cartao, type Fatura, faturaDaCompra, faturaDoMes, faturasProjetadas } from "@/dominio/faturas";
import { planejarPrevistos } from "@/dominio/recorrencias";
import { gerarParcelas } from "@/dominio/parcelas";
import { projetar, type LancamentoP } from "@/dominio/projecao";
import { saldoEm, saldoInvestimentoEm } from "@/dominio/saldos";

export const HORIZONTE_MESES = 12;

export type Cliente = Awaited<ReturnType<typeof supabaseServidor>>;

const mes = (d: string): Mes => d.slice(0, 7);

function falhou(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** O PostgREST limita cada resposta a 1000 linhas: busca página por página. */
export async function todasAsLinhas<T>(
  pagina: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const TAMANHO = 1000;
  const linhas: T[] = [];
  for (let de = 0; ; de += TAMANHO) {
    const { data, error } = await pagina(de, de + TAMANHO - 1);
    falhou(error);
    linhas.push(...data!);
    if (data!.length < TAMANHO) return linhas;
  }
}

export async function carregarCategorias(db?: Cliente) {
  db ??= await supabaseServidor();
  const { data, error } = await db.from("categorias").select("*").eq("ativa", true).order("ordem");
  falhou(error);
  const todas = data!;
  const raizes = todas.filter((c) => !c.pai_id);
  const raizDe = new Map(todas.map((c) => [c.id, c.pai_id ?? c.id]));
  return { todas, raizes, raizDe };
}

export async function carregarContas(db?: Cliente) {
  db ??= await supabaseServidor();
  const { data, error } = await db.from("contas").select("*").eq("ativa", true).order("criado_em");
  falhou(error);
  return data!;
}

function paraCartao(c: { id: string; dia_fechamento: number | null; dia_vencimento: number | null }): Cartao {
  return { id: c.id, diaFechamento: c.dia_fechamento!, diaVencimento: c.dia_vencimento! };
}

function paraFatura(f: {
  id: string;
  cartao_id: string;
  mes_referencia: string;
  data_fechamento: string;
  data_vencimento: string;
}): Fatura {
  return {
    id: f.id,
    cartaoId: f.cartao_id,
    mesReferencia: mes(f.mes_referencia),
    dataFechamento: f.data_fechamento,
    dataVencimento: f.data_vencimento,
  };
}

/** Devolve o id da fatura em que cai uma compra no cartão, criando a fatura se preciso. */
export async function garantirFatura(db: Cliente, cartaoId: string, data: string): Promise<string> {
  const { data: conta, error } = await db.from("contas").select("*").eq("id", cartaoId).single();
  falhou(error);
  const { data: existentes, error: e2 } = await db.from("faturas").select("*").eq("cartao_id", cartaoId);
  falhou(e2);
  const alvo = faturaDaCompra(data, paraCartao(conta!), existentes!.map(paraFatura));
  if ("id" in alvo) return alvo.id;
  const { data: nova, error: e3 } = await db
    .from("faturas")
    .upsert(
      {
        cartao_id: cartaoId,
        mes_referencia: primeiroDia(alvo.mesReferencia),
        data_fechamento: alvo.dataFechamento,
        data_vencimento: alvo.dataVencimento,
      },
      { onConflict: "cartao_id,mes_referencia" },
    )
    .select("id")
    .single();
  falhou(e3);
  return nova!.id;
}

/**
 * Mantém os lançamentos previstos das recorrências na janela do mês atual
 * até o fim do horizonte. Idempotente: pode ser chamada a cada carregamento.
 */
export async function sincronizarRecorrencias(db?: Cliente, apenasId?: string) {
  db ??= await supabaseServidor();
  const de = mesDe(await hoje());
  const ate = somarMeses(de, HORIZONTE_MESES - 1);

  let q = db.from("recorrencias").select("*, recorrencia_valores(*), contas(tipo)");
  if (apenasId) q = q.eq("id", apenasId);
  const { data: recs, error } = await q;
  falhou(error);

  for (const r of recs!) {
    const { data: existentes, error: e2 } = await db
      .from("lancamentos")
      .select("id, recorrencia_mes, status, editado_manualmente, valor_centavos, data")
      .eq("recorrencia_id", r.id)
      .gte("recorrencia_mes", primeiroDia(de));
    falhou(e2);

    const plano = planejarPrevistos(
      {
        id: r.id,
        natureza: r.natureza as "despesa" | "receita",
        diaDoMes: r.dia_do_mes,
        inicioMes: mes(r.inicio_mes),
        fimMes: r.fim_mes ? mes(r.fim_mes) : null,
        vigencias: r.recorrencia_valores.map((v) => ({ aPartirDe: mes(v.a_partir_de), valor: v.valor_centavos })),
      },
      de,
      ate,
      existentes!.map((x) => ({
        id: x.id,
        mes: mes(x.recorrencia_mes!),
        status: x.status,
        editadoManualmente: x.editado_manualmente,
        valor: x.valor_centavos,
        data: x.data,
      })),
    );

    const ehCartao = r.contas?.tipo === "cartao";
    for (const c of plano.criar) {
      const { error: e } = await db.from("lancamentos").insert({
        conta_id: r.conta_id,
        data: c.data,
        valor_centavos: c.valor,
        natureza: r.natureza,
        status: "previsto",
        categoria_id: r.categoria_id,
        descricao: r.descricao,
        recorrencia_id: r.id,
        recorrencia_mes: primeiroDia(c.mes),
        fatura_id: ehCartao ? await garantirFatura(db, r.conta_id, c.data) : null,
      });
      // outra página pode ter criado o mesmo previsto ao mesmo tempo: tudo bem
      if (e?.code !== "23505") falhou(e);
    }
    for (const u of plano.atualizar) {
      const { error: e } = await db
        .from("lancamentos")
        .update({
          data: u.data,
          valor_centavos: u.valor,
          fatura_id: ehCartao ? await garantirFatura(db, r.conta_id, u.data) : null,
        })
        .eq("id", u.id);
      falhou(e);
    }
    if (plano.remover.length) {
      const { error: e } = await db.from("lancamentos").delete().in("id", plano.remover);
      falhou(e);
    }
  }
}

/** Carrega tudo que a projeção precisa e calcula os 12 meses. */
export async function carregarPainel() {
  const db = await supabaseServidor();
  await sincronizarRecorrencias(db);
  const dataHoje = await hoje();

  const [contas, categorias, faturasR, linhas, orcR, saldosR] = await Promise.all([
    carregarContas(db),
    carregarCategorias(db),
    db.from("faturas").select("*"),
    todasAsLinhas((de, ate) =>
      db
        .from("lancamentos")
        .select("id, conta_id, data, valor_centavos, natureza, status, categoria_id, fatura_id, transferencia_id")
        .order("id")
        .range(de, ate),
    ),
    db.from("orcamentos").select("*"),
    db.from("saldos_informados").select("*"),
  ]);
  [faturasR, orcR, saldosR].forEach((r) => falhou(r.error));

  const lancamentos: LancamentoP[] = linhas.map((l) => ({
    id: l.id,
    contaId: l.conta_id,
    data: l.data,
    valor: l.valor_centavos,
    natureza: l.natureza,
    status: l.status,
    categoriaRaizId: l.categoria_id ? categorias.raizDe.get(l.categoria_id) ?? null : null,
    faturaId: l.fatura_id,
    transferenciaId: l.transferencia_id,
  }));

  const ancorasDe = (contaId: string) =>
    saldosR.data!.filter((s) => s.conta_id === contaId).map((s) => ({ data: s.data, saldo: s.saldo_centavos }));
  const confirmadosDe = (contaId: string) =>
    lancamentos
      .filter((l) => l.contaId === contaId && l.status === "confirmado")
      .map((l) => ({ data: l.data, valor: l.valor }));

  const correntes = contas.filter((c) => c.tipo === "corrente");
  const saldosContas = correntes.map((c) => ({
    conta: c,
    saldo: ancorasDe(c.id).length ? saldoEm(dataHoje, ancorasDe(c.id), confirmadosDe(c.id)) : 0,
  }));
  const saldosInvestimentos = contas
    .filter((c) => c.tipo === "investimento")
    .map((c) => ({ conta: c, saldo: saldoInvestimentoEm(dataHoje, ancorasDe(c.id), confirmadosDe(c.id)) }));

  const orcamentos = Map.groupBy(orcR.data!, (o) => o.categoria_id);
  const projecao = projetar({
    hoje: dataHoje,
    meses: HORIZONTE_MESES,
    saldoCaixaHoje: saldosContas.reduce((s, x) => s + x.saldo, 0),
    contas: contas.map((c) => ({ id: c.id, tipo: c.tipo })),
    cartoes: contas.filter((c) => c.tipo === "cartao").map(paraCartao),
    faturas: faturasR.data!.map(paraFatura),
    lancamentos,
    categorias: categorias.raizes.map((c) => ({
      id: c.id,
      tipo: c.tipo,
      contaHabitualId: c.conta_habitual_id,
    })),
    orcamentos: [...orcamentos].map(([categoriaId, lista]) => ({
      categoriaId,
      vigencias: lista.map((o) => ({ aPartirDe: mes(o.a_partir_de), valor: o.valor_centavos })),
    })),
  });

  const faturas = faturasR.data!.map(paraFatura);
  const situacoes = new Map(
    faturasProjetadas(
      faturas,
      lancamentos.filter((l) => l.faturaId).map((l) => ({
        faturaId: l.faturaId!,
        valor: l.valor,
        ehPagamento: l.natureza === "transferencia",
      })),
      dataHoje,
    ).map((s) => [s.faturaId, s]),
  );
  const nomeConta = new Map(contas.map((c) => [c.id, c.nome]));
  const proximasFaturas = faturas
    .filter((f) => f.dataVencimento >= dataHoje && situacoes.get(f.id)!.aPagar > 0)
    .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento))
    .slice(0, 4)
    .map((f) => ({ ...f, cartao: nomeConta.get(f.cartaoId) ?? "", aPagar: situacoes.get(f.id)!.aPagar }));

  return { hoje: dataHoje, contas, categorias, saldosContas, saldosInvestimentos, projecao, proximasFaturas };
}

/** Data de hoje (São Paulo) lida no momento da requisição, nunca no prerender. */
export async function hoje(): Promise<string> {
  await io();
  return hojeSP();
}

/** Depois de mudar datas de fatura: recoloca cada compra do cartão na fatura certa. */
export async function realocarComprasDoCartao(db: Cliente, cartaoId: string) {
  const { data: conta, error } = await db.from("contas").select("*").eq("id", cartaoId).single();
  falhou(error);
  const { data: faturas, error: e2 } = await db.from("faturas").select("*").eq("cartao_id", cartaoId);
  falhou(e2);
  const conhecidas = faturas!.map(paraFatura);
  const compras = await todasAsLinhas((de, ate) =>
    db
      .from("lancamentos")
      .select("id, data, fatura_id")
      .eq("conta_id", cartaoId)
      .neq("natureza", "transferencia")
      .order("id")
      .range(de, ate),
  );
  for (const c of compras) {
    const alvo = faturaDaCompra(c.data, paraCartao(conta!), conhecidas);
    const id = "id" in alvo ? alvo.id : await garantirFatura(db, cartaoId, c.data);
    if (id !== c.fatura_id) falhou((await db.from("lancamentos").update({ fatura_id: id }).eq("id", c.id)).error);
  }
}

/**
 * Compra parcelada: a compra-mãe e uma parcela em cada fatura futura (Q7, Q41).
 * Na importação, `aPartirDe` pula parcelas já cobradas e `faturaDaPrimeira`
 * força a fatura do arquivo para a parcela que veio nele.
 */
export async function criarParcelamento(
  db: Cliente,
  p: {
    cartaoId: string;
    descricao: string;
    categoriaId: string | null;
    dataCompra: string;
    valorTotal: number;
    parcelas: number;
    aPartirDe?: number;
    faturaDaPrimeira?: string;
    importacao?: { importacaoId: string; idExterno: string | null; descricaoOriginal: string; estabelecimento: string };
  },
) {
  const { data: mae, error } = await db
    .from("parcelamentos")
    .insert({
      cartao_id: p.cartaoId,
      descricao: p.descricao,
      categoria_id: p.categoriaId,
      data_compra: p.dataCompra,
      valor_total_centavos: p.valorTotal,
      total_parcelas: p.parcelas,
    })
    .select("id")
    .single();
  falhou(error);
  const inicio = p.aPartirDe ?? 1;
  const linhas = [];
  for (const parc of gerarParcelas(p.valorTotal, p.parcelas, p.dataCompra)) {
    if (parc.numero < inicio) continue;
    const primeira = parc.numero === inicio;
    linhas.push({
      conta_id: p.cartaoId,
      data: parc.data,
      valor_centavos: -parc.valor,
      natureza: "despesa" as const,
      status: "confirmado" as const,
      categoria_id: p.categoriaId,
      descricao: `${p.descricao} (${parc.numero}/${p.parcelas})`,
      parcelamento_id: mae!.id,
      parcela_numero: parc.numero,
      fatura_id: primeira && p.faturaDaPrimeira ? p.faturaDaPrimeira : await garantirFatura(db, p.cartaoId, parc.data),
      estabelecimento: p.importacao?.estabelecimento ?? null,
      ...(primeira && p.importacao
        ? {
            importacao_id: p.importacao.importacaoId,
            id_externo: p.importacao.idExterno,
            descricao_original: p.importacao.descricaoOriginal,
          }
        : {}),
    });
  }
  falhou((await db.from("lancamentos").insert(linhas)).error);
  return mae!.id;
}

/** Fatura de um cartão pelo mês de vencimento, criando-a se ainda não existir. */
/**
 * Qual fatura um pagamento feito em `data` quita: a última que já fechou
 * (a anterior à que está aberta naquela data).
 */
export async function faturaPagaEm(db: Cliente, cartaoId: string, data: string): Promise<string> {
  const { data: conta, error } = await db.from("contas").select("*").eq("id", cartaoId).single();
  falhou(error);
  const { data: existentes, error: e2 } = await db.from("faturas").select("*").eq("cartao_id", cartaoId);
  falhou(e2);
  const aberta = faturaDaCompra(data, paraCartao(conta!), existentes!.map(paraFatura));
  return garantirFaturaDoMes(db, cartaoId, somarMeses(aberta.mesReferencia, -1));
}

export async function garantirFaturaDoMes(db: Cliente, cartaoId: string, mesReferencia: string): Promise<string> {
  const { data: conta, error } = await db.from("contas").select("*").eq("id", cartaoId).single();
  falhou(error);
  const { data: existente } = await db
    .from("faturas")
    .select("id")
    .eq("cartao_id", cartaoId)
    .eq("mes_referencia", primeiroDia(mesReferencia))
    .maybeSingle();
  if (existente) return existente.id;
  const f = faturaDoMes(paraCartao(conta!), mesReferencia);
  const { data: nova, error: e2 } = await db
    .from("faturas")
    .insert({
      cartao_id: cartaoId,
      mes_referencia: primeiroDia(mesReferencia),
      data_fechamento: f.dataFechamento,
      data_vencimento: f.dataVencimento,
    })
    .select("id")
    .single();
  falhou(e2);
  return nova!.id;
}
