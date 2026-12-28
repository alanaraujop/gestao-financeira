import type { ArquivoLido, ItemLido } from "./tipos";

/** Divide uma linha CSV respeitando aspas. */
function dividir(linha: string, sep: string): string[] {
  const campos: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else aspas = !aspas;
    } else if (c === sep && !aspas) {
      campos.push(atual.trim());
      atual = "";
    } else atual += c;
  }
  campos.push(atual.trim());
  return campos;
}

const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const COLUNAS = {
  data: ["data", "date", "data lancamento", "data da compra", "data de lancamento"],
  descricao: ["descricao", "title", "titulo", "historico", "lancamento", "estabelecimento", "description", "detalhe"],
  valor: ["valor", "amount", "valor (r$)", "valor r$", "valor em r$", "quantia"],
  id: ["identificador", "id", "fitid", "codigo"],
};

function acharColuna(cabecalho: string[], nomes: string[]): number {
  return cabecalho.findIndex((c) => nomes.includes(sem(c)));
}

export function lerDataBr(v: string): string | null {
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

/** "1.234,56", "-1234.56", "R$ 1.234,56", "(12,00)" → centavos */
export function lerValorBr(v: string): number | null {
  let s = v.replace(/R\$|\s/g, "");
  let negativo = false;
  if (/^\(.*\)$/.test(s)) {
    negativo = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    negativo = !negativo;
    s = s.slice(1);
  }
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 1.234 sem centavos
  const n = Number(s);
  if (!s || !Number.isFinite(n)) return null;
  return Math.round(n * 100) * (negativo ? -1 : 1);
}

/**
 * CSV genérico: detecta separador e colunas pelo cabeçalho. O sinal fica como
 * no arquivo; quem chama decide se inverte (ver `normalizarSinal`).
 */
export function lerCsv(texto: string): ArquivoLido {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) throw new Error("O arquivo CSV está vazio.");
  const primeira = linhas[0];
  const sep = [";", ",", "\t"].sort((a, b) => primeira.split(b).length - primeira.split(a).length)[0];
  const cab = dividir(primeira, sep);
  const iData = acharColuna(cab, COLUNAS.data);
  const iDesc = acharColuna(cab, COLUNAS.descricao);
  const iValor = acharColuna(cab, COLUNAS.valor);
  const iId = acharColuna(cab, COLUNAS.id);
  if (iData < 0 || iValor < 0) {
    throw new Error(`Não reconheci as colunas do CSV (${cab.join(", ")}). Preciso de data e valor.`);
  }
  const itens: ItemLido[] = [];
  linhas.slice(1).forEach((linha, n) => {
    const c = dividir(linha, sep);
    const data = lerDataBr(c[iData] ?? "");
    const valor = lerValorBr(c[iValor] ?? "");
    if (!data || valor === null) {
      throw new Error(`Linha ${n + 2} do CSV com data ou valor inválido: "${linha}"`);
    }
    if (valor === 0) return;
    itens.push({
      data,
      valor,
      descricao: (iDesc >= 0 ? c[iDesc] : "") || "Sem descrição",
      idExterno: iId >= 0 && c[iId] ? c[iId] : null,
    });
  });
  // Fatura de cartão costuma vir sem identificador e com compras positivas
  const tipoConta = iId >= 0 ? "corrente" : "desconhecido";
  return { formato: "csv", tipoConta, itens, saldoFinal: null };
}

/**
 * No cartão, compras devem ficar negativas. Arquivos de fatura costumam trazer
 * compras positivas e pagamentos/estornos negativos: se a maioria das linhas
 * for positiva, inverte tudo (um pagamento grande não pesa mais que as compras).
 */
export function normalizarSinal(itens: ItemLido[], tipo: "corrente" | "cartao"): ItemLido[] {
  if (tipo !== "cartao") return itens;
  const positivos = itens.filter((i) => i.valor > 0).length;
  return positivos > itens.length / 2 ? itens.map((i) => ({ ...i, valor: -i.valor })) : itens;
}
