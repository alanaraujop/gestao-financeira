import { type Data, type Mes, dataNoMes, mesDe, somarMeses } from "./datas";

export interface Cartao {
  id: string;
  diaFechamento: number;
  diaVencimento: number;
}

export interface Fatura {
  id: string;
  cartaoId: string;
  mesReferencia: Mes; // mês do vencimento
  dataFechamento: Data;
  dataVencimento: Data;
}

export type FaturaCalculada = Omit<Fatura, "id">;

/** Datas da fatura que fecha no mês `mesFechamento`, pelos dias do cartão. */
export function faturaQueFechaEm(cartao: Cartao, mesFechamento: Mes): FaturaCalculada {
  const venceNoMesSeguinte = cartao.diaVencimento <= cartao.diaFechamento;
  const mesVencimento = venceNoMesSeguinte ? somarMeses(mesFechamento, 1) : mesFechamento;
  return {
    cartaoId: cartao.id,
    mesReferencia: mesVencimento,
    dataFechamento: dataNoMes(mesFechamento, cartao.diaFechamento),
    dataVencimento: dataNoMes(mesVencimento, cartao.diaVencimento),
  };
}

/** Datas da fatura com vencimento no mês `mesReferencia`. */
export function faturaDoMes(cartao: Cartao, mesReferencia: Mes): FaturaCalculada {
  const venceNoMesSeguinte = cartao.diaVencimento <= cartao.diaFechamento;
  return faturaQueFechaEm(cartao, venceNoMesSeguinte ? somarMeses(mesReferencia, -1) : mesReferencia);
}

/**
 * Em qual fatura cai uma compra feita em `data`: a primeira cujo fechamento
 * é igual ou posterior à data. Faturas já gravadas (com datas possivelmente
 * editadas) têm precedência sobre as calculadas pelos dias do cartão.
 */
export function faturaDaCompra(
  data: Data,
  cartao: Cartao,
  conhecidas: Fatura[] = [],
): FaturaCalculada | Fatura {
  const doCartao = new Map(
    conhecidas.filter((f) => f.cartaoId === cartao.id).map((f) => [f.mesReferencia, f]),
  );
  const base = faturaQueFechaEm(cartao, mesDe(data)).mesReferencia;
  for (let i = -1; i <= 2; i++) {
    const mes = somarMeses(base, i);
    const f = doCartao.get(mes) ?? faturaDoMes(cartao, mes);
    if (data <= f.dataFechamento) return f;
  }
  throw new Error(`Não foi possível achar a fatura para ${data}`);
}

export interface LancamentoCartao {
  faturaId: string;
  valor: number; // centavos, com sinal (compra negativa, estorno e pagamento positivos)
  ehPagamento: boolean;
}

export interface FaturaProjetada {
  faturaId: string;
  vencida: boolean;
  devido: number; // gastos da fatura + o que ficou de faturas vencidas
  pago: number;
  emAberto: number; // devido − pago (numa vencida, é o que passou para a seguinte)
  aPagar: number; // o que ainda sai do caixa no vencimento (0 se vencida)
  noCaixa: number; // quanto esta fatura pesa no caixa do mês do vencimento
}

/**
 * Situação das faturas de cada cartão, para a tela e para a projeção. O que ficou sem pagar de uma fatura já vencida passa para a
 * seguinte (não sai do caixa separado); faturas que ainda vão vencer são
 * consideradas pagas integralmente, então não carregam saldo adiante.
 */
export function faturasProjetadas(
  faturas: Fatura[],
  lancamentos: LancamentoCartao[],
  hoje: Data,
): FaturaProjetada[] {
  const porFatura = new Map<string, { gastos: number; pagos: number }>();
  for (const l of lancamentos) {
    const acc = porFatura.get(l.faturaId) ?? { gastos: 0, pagos: 0 };
    if (l.ehPagamento) acc.pagos += l.valor;
    else acc.gastos += l.valor;
    porFatura.set(l.faturaId, acc);
  }
  const resultado: FaturaProjetada[] = [];
  for (const lista of Map.groupBy(faturas, (f) => f.cartaoId).values()) {
    lista.sort((a, b) => a.mesReferencia.localeCompare(b.mesReferencia));
    let carregado = 0;
    for (const f of lista) {
      const { gastos, pagos } = porFatura.get(f.id) ?? { gastos: 0, pagos: 0 };
      const devido = -gastos + carregado;
      const saldo = devido - pagos;
      const vencida = f.dataVencimento < hoje;
      const emAberto = Math.max(0, saldo);
      resultado.push({
        faturaId: f.id,
        vencida,
        devido,
        pago: pagos,
        emAberto,
        aPagar: vencida ? 0 : emAberto,
        // vencida: só o que foi pago (o resto já está na seguinte); futura: tudo
        noCaixa: vencida ? pagos : Math.max(0, devido),
      });
      // Pagar a mais vira crédito na próxima, exceto numa fatura sem nenhuma
      // compra lançada: é fatura de antes do início do uso, cujas compras não
      // estão aqui, e o pagamento não deve virar crédito fantasma.
      const semHistorico = gastos === 0 && carregado === 0;
      carregado = vencida ? (semHistorico ? Math.max(0, saldo) : saldo) : Math.min(0, saldo);
    }
  }
  return resultado;
}
