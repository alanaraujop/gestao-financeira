import type { ArquivoLido, ItemLido } from "./tipos";

/** Lê o valor de uma tag OFX, no formato SGML (sem fechamento) ou XML. */
function tag(bloco: string, nome: string): string | null {
  const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"));
  return m ? m[1].trim() : null;
}

function dataOfx(v: string): string {
  // 20261215120000[-3:BRT] → 2026-12-15
  return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
}

function centavos(v: string): number {
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n)) throw new Error(`Valor inválido no OFX: ${v}`);
  return Math.round(n * 100);
}

export function lerOfx(texto: string): ArquivoLido {
  const ehCartao = /<CCSTMTRS>/i.test(texto) || /<CREDITCARDMSGSRSV1>/i.test(texto);
  const blocos = texto.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  const itens: ItemLido[] = blocos.map((b) => {
    const data = tag(b, "DTPOSTED");
    const valor = tag(b, "TRNAMT");
    if (!data || !valor) throw new Error("Transação do OFX sem data ou valor");
    const memo = tag(b, "MEMO");
    const nome = tag(b, "NAME");
    const descricao = [nome, memo].filter((x, i, arr) => x && arr.indexOf(x) === i).join(" - ") || "Sem descrição";
    return { data: dataOfx(data), valor: centavos(valor), descricao, idExterno: tag(b, "FITID") };
  });
  const saldo = texto.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]*)/i);
  return {
    formato: "ofx",
    tipoConta: ehCartao ? "cartao" : "corrente",
    itens,
    saldoFinal: saldo ? centavos(saldo[1].trim()) : null,
  };
}
