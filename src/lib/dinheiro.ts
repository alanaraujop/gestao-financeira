const formato = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarReais(centavos: number): string {
  return formato.format(centavos / 100);
}

/** "1.234,56", "1234.56", "1234" → centavos. Devolve null se não for um número. */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, "");
  if (!limpo) return null;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const n = Number(normalizado);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function nomeMes(mes: string, comAno = true): string {
  const [a, m] = mes.split("-").map(Number);
  return comAno ? `${meses[m - 1]}/${String(a).slice(2)}` : meses[m - 1];
}

export function formatarData(data: string): string {
  const [, m, d] = data.split("-");
  return `${d}/${m}`;
}

/** Data de hoje no fuso de São Paulo, como YYYY-MM-DD. */
export function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}
