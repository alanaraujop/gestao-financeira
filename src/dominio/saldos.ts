import type { Data } from "./datas";

export interface Ancora {
  data: Data;
  saldo: number;
}

export interface Movimento {
  data: Data;
  valor: number;
}

/**
 * Saldo de uma conta corrente no fim do dia `data`, a partir da âncora mais
 * próxima (Q40: o saldo de hoje reconstrói o passado). Só movimentos confirmados.
 */
export function saldoEm(data: Data, ancoras: Ancora[], movimentos: Movimento[]): number {
  if (ancoras.length === 0) throw new Error("conta sem saldo informado");
  const distancia = (a: Ancora) => Math.abs(Date.parse(a.data) - Date.parse(data));
  const ancora = ancoras.reduce((melhor, a) => (distancia(a) < distancia(melhor) ? a : melhor));
  let saldo = ancora.saldo;
  for (const m of movimentos) {
    if (data > ancora.data && m.data > ancora.data && m.data <= data) saldo += m.valor;
    if (data < ancora.data && m.data > data && m.data <= ancora.data) saldo -= m.valor;
  }
  return saldo;
}

/**
 * Saldo de um investimento: última âncora até a data, mais aportes e menos
 * resgates depois dela (o rendimento só aparece na próxima atualização manual).
 */
export function saldoInvestimentoEm(data: Data, ancoras: Ancora[], movimentos: Movimento[]): number {
  const anteriores = ancoras.filter((a) => a.data <= data).sort((a, b) => a.data.localeCompare(b.data));
  const ancora = anteriores.at(-1) ?? { data: "0000-00-00", saldo: 0 };
  return movimentos
    .filter((m) => m.data > ancora.data && m.data <= data)
    .reduce((s, m) => s + m.valor, ancora.saldo);
}
