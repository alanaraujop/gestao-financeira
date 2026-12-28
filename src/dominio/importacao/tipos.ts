import type { Data } from "../datas";

export interface ItemLido {
  data: Data;
  valor: number; // centavos, do ponto de vista da conta: negativo = saída / compra
  descricao: string;
  idExterno: string | null;
}

export interface ArquivoLido {
  formato: "ofx" | "csv";
  tipoConta: "corrente" | "cartao" | "desconhecido";
  itens: ItemLido[];
  saldoFinal: number | null; // OFX LEDGERBAL (conta) ou saldo da fatura (cartão), se houver
}
