import { describe, expect, it } from "vitest";
import { dataNoMes, somarMeses, somarMesesData } from "./datas";
import { faturaDaCompra, faturaDoMes, faturasProjetadas, type Cartao, type Fatura } from "./faturas";
import { gerarParcelas } from "./parcelas";
import { planejarPrevistos, valorVigente } from "./recorrencias";
import { saldoEm, saldoInvestimentoEm } from "./saldos";

const nubank: Cartao = { id: "nu", diaFechamento: 3, diaVencimento: 10 };
const santander: Cartao = { id: "san", diaFechamento: 25, diaVencimento: 5 };

describe("datas", () => {
  it("soma meses atravessando o ano", () => {
    expect(somarMeses("2027-11", 3)).toBe("2028-02");
    expect(somarMeses("2027-01", -1)).toBe("2026-12");
  });
  it("ajusta o dia ao fim de meses curtos", () => {
    expect(dataNoMes("2027-02", 31)).toBe("2027-02-28");
    expect(somarMesesData("2027-01-31", 1)).toBe("2027-02-28");
  });
});

describe("em qual fatura cai a compra", () => {
  it("Nubank: até o fechamento vai para a fatura do mês; depois, para a seguinte", () => {
    expect(faturaDaCompra("2027-03-03", nubank).mesReferencia).toBe("2027-03");
    expect(faturaDaCompra("2027-03-04", nubank).mesReferencia).toBe("2027-04");
    expect(faturaDaCompra("2027-03-31", nubank).mesReferencia).toBe("2027-04");
  });
  it("Santander: fecha no dia 25 e vence no mês seguinte", () => {
    expect(faturaDaCompra("2027-03-25", santander).mesReferencia).toBe("2027-04");
    expect(faturaDaCompra("2027-03-26", santander).mesReferencia).toBe("2027-05");
    expect(faturaDoMes(santander, "2027-04")).toMatchObject({
      dataFechamento: "2027-03-25",
      dataVencimento: "2027-04-05",
    });
  });
  it("respeita fechamento editado numa fatura já gravada", () => {
    const editada: Fatura = {
      id: "f",
      cartaoId: "nu",
      mesReferencia: "2027-04",
      dataFechamento: "2027-04-05", // banco empurrou o fechamento
      dataVencimento: "2027-04-12",
    };
    expect(faturaDaCompra("2027-04-04", nubank, [editada]).mesReferencia).toBe("2027-04");
    expect(faturaDaCompra("2027-04-06", nubank, [editada]).mesReferencia).toBe("2027-05");
  });
});

describe("situação das faturas", () => {
  const faturas: Fatura[] = ["2027-03", "2027-04", "2027-05"].map((m, i) => ({
    id: `f${i}`,
    cartaoId: "nu",
    mesReferencia: m,
    ...(({ dataFechamento, dataVencimento }) => ({ dataFechamento, dataVencimento }))(faturaDoMes(nubank, m)),
  }));
  const compras = [
    { faturaId: "f0", valor: -100000, ehPagamento: false }, // R$ 1.000 em março
    { faturaId: "f1", valor: -50000, ehPagamento: false }, // R$ 500 em abril
    { faturaId: "f1", valor: 2000, ehPagamento: false }, // estorno de R$ 20
    { faturaId: "f2", valor: -30000, ehPagamento: false }, // R$ 300 em maio
  ];

  it("faturas futuras não acumulam umas nas outras (serão pagas)", () => {
    const s = faturasProjetadas(faturas, compras, "2027-03-01");
    expect(s.map((x) => x.devido)).toEqual([100000, 48000, 30000]);
    expect(s.map((x) => x.noCaixa)).toEqual([100000, 48000, 30000]);
  });

  it("pagamento parcial de fatura vencida: o resto vai para a seguinte e entra no caixa uma vez só", () => {
    const s = faturasProjetadas(
      faturas,
      [...compras, { faturaId: "f0", valor: 60000, ehPagamento: true }], // pagou R$ 600 de R$ 1.000
      "2027-03-20",
    );
    expect(s[0]).toMatchObject({ vencida: true, devido: 100000, pago: 60000, emAberto: 40000, aPagar: 0, noCaixa: 60000 });
    expect(s[1]).toMatchObject({ vencida: false, devido: 88000, aPagar: 88000, noCaixa: 88000 });
    expect(s[2].devido).toBe(30000);
    // total no caixa = tudo que foi comprado
    expect(s.reduce((t, x) => t + x.noCaixa, 0)).toBe(100000 + 48000 + 30000);
  });

  it("pagamento de fatura antiga sem compras lançadas não vira crédito", () => {
    const s = faturasProjetadas(faturas, [{ faturaId: "f0", valor: 15000, ehPagamento: true }, ...compras.filter((c) => c.faturaId !== "f0")], "2027-03-20");
    expect(s[1].devido).toBe(-compras.filter((c) => c.faturaId === "f1").reduce((a, c) => a + c.valor, 0));
  });

  it("pagar a mais vira crédito na fatura seguinte", () => {
    const s = faturasProjetadas(faturas, [...compras, { faturaId: "f0", valor: 110000, ehPagamento: true }], "2027-03-20");
    expect(s[1].devido).toBe(48000 - 10000);
  });
});

describe("parcelas", () => {
  it("divide em N com o resto na primeira e uma data por mês", () => {
    const p = gerarParcelas(100000, 3, "2027-01-31");
    expect(p.map((x) => x.valor)).toEqual([33334, 33333, 33333]);
    expect(p.map((x) => x.data)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
});

describe("recorrências", () => {
  const aluguel = {
    id: "r",
    natureza: "despesa" as const,
    diaDoMes: 5,
    inicioMes: "2027-01",
    fimMes: null,
    vigencias: [
      { aPartirDe: "2027-01", valor: 200000 },
      { aPartirDe: "2027-06", valor: 220000 }, // reajuste
    ],
  };

  it("usa a vigência mais recente", () => {
    expect(valorVigente(aluguel.vigencias, "2027-05")).toBe(200000);
    expect(valorVigente(aluguel.vigencias, "2027-06")).toBe(220000);
    expect(valorVigente(aluguel.vigencias, "2026-12")).toBeNull();
  });

  it("cria os previstos que faltam e atualiza os desatualizados", () => {
    const plano = planejarPrevistos(aluguel, "2027-05", "2027-07", [
      { id: "a", mes: "2027-05", status: "confirmado", editadoManualmente: false, valor: -199000, data: "2027-05-05" },
      { id: "b", mes: "2027-06", status: "previsto", editadoManualmente: false, valor: -200000, data: "2027-06-05" },
    ]);
    expect(plano.atualizar).toEqual([{ id: "b", mes: "2027-06", data: "2027-06-05", valor: -220000 }]);
    expect(plano.criar).toEqual([{ mes: "2027-07", data: "2027-07-05", valor: -220000 }]);
    expect(plano.remover).toEqual([]);
  });

  it("ao encerrar, remove previstos futuros mas não toca nos editados à mão", () => {
    const plano = planejarPrevistos({ ...aluguel, fimMes: "2027-06" }, "2027-06", "2027-08", [
      { id: "b", mes: "2027-07", status: "previsto", editadoManualmente: false, valor: -220000, data: "2027-07-05" },
      { id: "c", mes: "2027-08", status: "previsto", editadoManualmente: true, valor: -1, data: "2027-08-05" },
    ]);
    expect(plano.remover).toEqual(["b"]);
    expect(plano.criar.map((c) => c.mes)).toEqual(["2027-06"]);
  });
});

describe("saldos", () => {
  const movimentos = [
    { data: "2027-03-10", valor: -5000 },
    { data: "2027-03-20", valor: 300000 },
    { data: "2027-03-28", valor: -10000 },
  ];
  it("reconstrói o passado a partir do saldo de hoje", () => {
    const ancoras = [{ data: "2027-03-25", saldo: 500000 }];
    expect(saldoEm("2027-03-15", ancoras, movimentos)).toBe(200000);
    expect(saldoEm("2027-03-01", ancoras, movimentos)).toBe(205000);
    expect(saldoEm("2027-03-31", ancoras, movimentos)).toBe(490000);
  });
  it("investimento parte da última atualização manual mais aportes", () => {
    const ancoras = [
      { data: "2027-01-01", saldo: 1000000 },
      { data: "2027-03-01", saldo: 1050000 },
    ];
    expect(saldoInvestimentoEm("2027-03-15", ancoras, [{ data: "2027-03-10", valor: 50000 }])).toBe(1100000);
  });
});
