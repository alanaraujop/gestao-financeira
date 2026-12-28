import { describe, expect, it } from "vitest";
import { lerCsv, lerDataBr, lerValorBr, normalizarSinal } from "./csv";
import { acharDuplicatas } from "./duplicatas";
import { detectarParcela, normalizarEstabelecimento, pareceTipo } from "./normalizar";
import { lerOfx } from "./ofx";

const OFX_CONTA = `OFXHEADER:100
DATA:OFXSGML
CHARSET:1252

<OFX>
<BANKMSGSRSV1><STMTTRNRS><STMTRS>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261210000000[-3:BRT]
<TRNAMT>-2500.00
<FITID>abc-1
<MEMO>Aluguel dezembro
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261205
<TRNAMT>8100,00
<FITID>abc-2
<NAME>EMPRESA LTDA
<MEMO>Salario
</STMTTRN>
</BANKTRANLIST>
<LEDGERBAL><BALAMT>5000.00<DTASOF>20261226</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

describe("OFX", () => {
  it("lê transações SGML de conta, com vírgula ou ponto decimal", () => {
    const r = lerOfx(OFX_CONTA);
    expect(r.tipoConta).toBe("corrente");
    expect(r.saldoFinal).toBe(500000);
    expect(r.itens).toEqual([
      { data: "2026-12-10", valor: -250000, descricao: "Aluguel dezembro", idExterno: "abc-1" },
      { data: "2026-12-05", valor: 810000, descricao: "EMPRESA LTDA - Salario", idExterno: "abc-2" },
    ]);
  });
  it("reconhece OFX de cartão", () => {
    expect(lerOfx("<OFX><CREDITCARDMSGSRSV1><CCSTMTRS></CCSTMTRS></CREDITCARDMSGSRSV1></OFX>").tipoConta).toBe("cartao");
  });
});

describe("CSV", () => {
  it("lê fatura no estilo date,title,amount e inverte o sinal das compras", () => {
    const r = lerCsv("date,title,amount\n2026-12-20,Mercado Bom Preço,120.50\n2026-12-21,\"Loja, Centro - Parcela 2/6\",200.00\n2026-12-22,Pagamento recebido,-500.00\n");
    expect(r.itens.map((i) => i.valor)).toEqual([12050, 20000, -50000]);
    expect(r.itens[1].descricao).toBe("Loja, Centro - Parcela 2/6");
    const cartao = normalizarSinal(r.itens, "cartao");
    expect(cartao.map((i) => i.valor)).toEqual([-12050, -20000, 50000]);
  });
  it("lê extrato no estilo Data,Valor,Identificador,Descrição com ponto e vírgula e data brasileira", () => {
    const r = lerCsv("Data;Valor;Identificador;Descrição\n05/12/2026;8.100,00;id-1;Transferência recebida\n10/12/2026;-2.500,00;id-2;Pagamento de boleto\n");
    expect(r.tipoConta).toBe("corrente");
    expect(r.itens).toEqual([
      { data: "2026-12-05", valor: 810000, descricao: "Transferência recebida", idExterno: "id-1" },
      { data: "2026-12-10", valor: -250000, descricao: "Pagamento de boleto", idExterno: "id-2" },
    ]);
  });
  it("explica quando não reconhece as colunas", () => {
    expect(() => lerCsv("a,b\n1,2")).toThrow(/Não reconheci as colunas/);
  });
  it("formatos de data e valor", () => {
    expect(lerDataBr("5/1/27")).toBe("2027-01-05");
    expect(lerValorBr("R$ 1.234,56")).toBe(123456);
    expect(lerValorBr("(12,00)")).toBe(-1200);
    expect(lerValorBr("-1234.5")).toBe(-123450);
  });
});

describe("normalização", () => {
  it("detecta parcelas em formatos comuns", () => {
    expect(detectarParcela("MAGAZINE PARC 03/10")).toEqual({ numero: 3, total: 10 });
    expect(detectarParcela("Loja - Parcela 2/6")).toEqual({ numero: 2, total: 6 });
    expect(detectarParcela("Netflix")).toBeNull();
    expect(detectarParcela("Compra 7/5")).toBeNull();
  });
  it("gera a mesma chave para o mesmo estabelecimento", () => {
    expect(normalizarEstabelecimento("IFD*Restaurante Sabor 1234")).toBe("restaurante sabor");
    expect(normalizarEstabelecimento("Restaurante Sabôr")).toBe("restaurante sabor");
    expect(normalizarEstabelecimento("MAGAZINE PARC 03/10")).toBe(normalizarEstabelecimento("MAGAZINE PARC 04/10"));
  });
  it("reconhece pagamento de fatura e investimentos no extrato", () => {
    expect(pareceTipo("Pagamento de fatura")).toBe("pagamento_fatura");
    expect(pareceTipo("Aplicação RDB")).toBe("aporte");
    expect(pareceTipo("Resgate RDB")).toBe("resgate");
    expect(pareceTipo("Padaria")).toBeNull();
  });
});

describe("duplicatas", () => {
  const existentes = [
    { id: "a", data: "2026-12-20", valor: -12050, idExterno: null },
    { id: "b", data: "2026-12-20", valor: -12050, idExterno: null },
    { id: "c", data: "2026-12-01", valor: -9990, idExterno: "x-1" },
  ];
  it("casa por identificador do banco e por valor com data próxima, uma vez cada", () => {
    expect(
      acharDuplicatas(
        [
          { data: "2026-12-21", valor: -12050, idExterno: null },
          { data: "2026-12-22", valor: -12050, idExterno: null },
          { data: "2026-12-23", valor: -12050, idExterno: null },
          { data: "2026-12-15", valor: -9990, idExterno: "x-1" },
          { data: "2026-12-28", valor: -12050, idExterno: null },
        ],
        existentes,
      ),
    ).toEqual(["a", "b", null, "c", null]);
  });

  it("casa previsto de fixo com valor real um pouco diferente, mas não um valor muito diferente", () => {
    const previstos = [
      { id: "sal", data: "2026-12-05", valor: 800000, idExterno: null, previsto: true },
      { id: "luz", data: "2026-12-15", valor: -20000, idExterno: null, previsto: true },
    ];
    expect(
      acharDuplicatas(
        [
          { data: "2026-12-05", valor: 810000, idExterno: null }, // salário com reajuste
          { data: "2026-12-16", valor: -30000, idExterno: null }, // 50% acima: não é a conta de luz
        ],
        previstos,
      ),
    ).toEqual(["sal", null]);
  });
});
