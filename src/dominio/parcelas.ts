import { type Data, somarMesesData } from "./datas";

export interface Parcela {
  numero: number;
  data: Data; // Q41: cada parcela pesa no orçamento do mês dela
  valor: number; // centavos, positivo
}

/** Divide o total em N parcelas; os centavos que sobram vão para a primeira, como fazem os bancos. */
export function gerarParcelas(valorTotal: number, total: number, dataCompra: Data): Parcela[] {
  if (!Number.isInteger(valorTotal) || valorTotal <= 0) throw new Error("valor total inválido");
  if (!Number.isInteger(total) || total < 2) throw new Error("parcelamento precisa de 2 ou mais parcelas");
  const base = Math.floor(valorTotal / total);
  const resto = valorTotal - base * total;
  return Array.from({ length: total }, (_, i) => ({
    numero: i + 1,
    data: somarMesesData(dataCompra, i),
    valor: base + (i === 0 ? resto : 0),
  }));
}
