const PADROES_PARCELA = [
  /\bparcela\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b/i,
  /\bparc\.?\s*(\d{1,2})\s*\/\s*(\d{1,2})\b/i,
  /\s(\d{1,2})\s*\/\s*(\d{1,2})\s*$/,
];

/** "LOJA X PARC 03/10" → { numero: 3, total: 10 } */
export function detectarParcela(descricao: string): { numero: number; total: number } | null {
  for (const p of PADROES_PARCELA) {
    const m = descricao.match(p);
    if (!m) continue;
    const numero = Number(m[1]);
    const total = Number(m[2]);
    if (total >= 2 && total <= 48 && numero >= 1 && numero <= total) return { numero, total };
  }
  return null;
}

/**
 * Chave estável do estabelecimento para aprender categorias:
 * sem acentos, sem parcela, sem números soltos, sem prefixos de adquirente.
 */
export function normalizarEstabelecimento(descricao: string): string {
  let s = descricao.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const p of PADROES_PARCELA) s = s.replace(p, " ");
  s = s
    .replace(/^(pg|pag|mp|ifd|ec|pp|dl|cielo|stone|sumup|pagseguro)\s*\*\s*/i, "")
    .replace(/\*/g, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s || descricao.toLowerCase().trim();
}

/** Palavras que indicam pagamento de fatura num extrato de conta. */
export function pareceTipo(descricao: string): "pagamento_fatura" | "aporte" | "resgate" | null {
  const s = descricao.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/pagamento (de )?fatura|pgto (de )?fatura|pagto cartao|pagamento cartao|fatura cartao|pagamento recebido|pagamento efetuado/.test(s)) return "pagamento_fatura";
  if (/aplicacao|aplic\b|investimento|compra de titulo|cdb/.test(s) && !/resgate/.test(s)) return "aporte";
  if (/resgate/.test(s)) return "resgate";
  return null;
}
