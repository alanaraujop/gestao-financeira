import { describe, expect, it } from "vitest";
import type { Cartao, Fatura } from "./faturas";
import { faturaDoMes } from "./faturas";
import { projetar, type EntradaProjecao, type LancamentoP } from "./projecao";

const nubank: Cartao = { id: "nu", diaFechamento: 3, diaVencimento: 10 };
const fatura = (m: string): Fatura => ({ id: `nu-${m}`, ...faturaDoMes(nubank, m) });

let seq = 0;
const l = (p: Partial<LancamentoP> & Pick<LancamentoP, "contaId" | "data" | "valor" | "natureza">): LancamentoP => ({
  id: `l${++seq}`,
  status: "confirmado",
  categoriaRaizId: null,
  faturaId: null,
  transferenciaId: null,
  ...p,
});

function base(extra: Partial<EntradaProjecao> = {}): EntradaProjecao {
  return {
    hoje: "2027-03-15",
    meses: 3,
    saldoCaixaHoje: 1_000_000,
    contas: [
      { id: "cc", tipo: "corrente" },
      { id: "nu", tipo: "cartao" },
      { id: "inv", tipo: "investimento" },
    ],
    cartoes: [nubank],
    faturas: ["2027-03", "2027-04", "2027-05", "2027-06"].map(fatura),
    lancamentos: [],
    categorias: [
      { id: "salario", tipo: "receita", contaHabitualId: null },
      { id: "moradia", tipo: "despesa", contaHabitualId: null },
      { id: "mercado", tipo: "despesa", contaHabitualId: null },
      { id: "investimentos", tipo: "investimento", contaHabitualId: null },
    ],
    orcamentos: [],
    ...extra,
  };
}

describe("projeção", () => {
  it("sobra = receitas − fixos em conta, e o saldo só soma o que ainda não aconteceu", () => {
    const r = projetar(
      base({
        lancamentos: [
          // salário de março já caiu (está no saldo de hoje); abril e maio previstos
          l({ contaId: "cc", data: "2027-03-05", valor: 800000, natureza: "receita", categoriaRaizId: "salario" }),
          l({ contaId: "cc", data: "2027-04-05", valor: 800000, natureza: "receita", status: "previsto", categoriaRaizId: "salario" }),
          l({ contaId: "cc", data: "2027-05-05", valor: 800000, natureza: "receita", status: "previsto", categoriaRaizId: "salario" }),
          // aluguel: março pago, abril e maio previstos
          l({ contaId: "cc", data: "2027-03-10", valor: -300000, natureza: "despesa", categoriaRaizId: "moradia" }),
          l({ contaId: "cc", data: "2027-04-10", valor: -300000, natureza: "despesa", status: "previsto", categoriaRaizId: "moradia" }),
          l({ contaId: "cc", data: "2027-05-10", valor: -300000, natureza: "despesa", status: "previsto", categoriaRaizId: "moradia" }),
        ],
      }),
    );
    expect(r.map((m) => m.sobra)).toEqual([500000, 500000, 500000]);
    expect(r.map((m) => m.saldoFinal)).toEqual([1_000_000, 1_500_000, 2_000_000]);
  });

  it("compra parcelada no cartão: pesa no orçamento de cada mês e sai do caixa pela fatura", () => {
    // 3x de R$ 300 em 20/03 → faturas de abril, maio e junho (Nubank fecha dia 3)
    const parcelas = [
      l({ contaId: "nu", data: "2027-03-20", valor: -30000, natureza: "despesa", categoriaRaizId: "mercado", faturaId: "nu-2027-04" }),
      l({ contaId: "nu", data: "2027-04-20", valor: -30000, natureza: "despesa", status: "previsto", categoriaRaizId: "mercado", faturaId: "nu-2027-05" }),
      l({ contaId: "nu", data: "2027-05-20", valor: -30000, natureza: "despesa", status: "previsto", categoriaRaizId: "mercado", faturaId: "nu-2027-06" }),
    ];
    const r = projetar(base({ lancamentos: parcelas }));
    expect(r.map((m) => m.categorias.find((c) => c.categoriaId === "mercado")!.realizado + m.categorias.find((c) => c.categoriaId === "mercado")!.previsto))
      .toEqual([30000, 30000, 30000]);
    expect(r.map((m) => m.faturas)).toEqual([0, 30000, 30000]);
    expect(r.map((m) => m.saldoFinal)).toEqual([1_000_000, 970_000, 940_000]);
  });

  it("pagamento parcial da fatura: o resto reaparece na fatura seguinte", () => {
    const r = projetar(
      base({
        hoje: "2027-03-12",
        lancamentos: [
          l({ contaId: "nu", data: "2027-02-15", valor: -100000, natureza: "despesa", categoriaRaizId: "mercado", faturaId: "nu-2027-03" }),
          // pagou R$ 600 de R$ 1.000 em 10/03
          l({ contaId: "cc", data: "2027-03-10", valor: -60000, natureza: "transferencia", transferenciaId: "t1" }),
          l({ contaId: "nu", data: "2027-03-10", valor: 60000, natureza: "transferencia", transferenciaId: "t1", faturaId: "nu-2027-03" }),
        ],
      }),
    );
    expect(r[0].faturas).toBe(60000); // vencida: entra pelo que foi pago
    expect(r[1].faturas).toBe(40000); // saldo que ficou, uma vez só
    expect(r[0].faturas + r[1].faturas).toBe(100000);
    expect(r[0].despesasConta).toBe(0); // pagamento não é despesa
    expect(r[1].saldoFinal).toBe(1_000_000 - 40000);
  });

  it("variáveis estimados: restante do orçamento sai no mês (conta) ou pela fatura (cartão, Q42)", () => {
    const orcamentos = [{ categoriaId: "mercado", vigencias: [{ aPartirDe: "2027-01", valor: 150000 }] }];
    const gasto = l({ contaId: "cc", data: "2027-03-02", valor: -50000, natureza: "despesa", categoriaRaizId: "mercado" });

    const porConta = projetar(base({ orcamentos, lancamentos: [gasto] }));
    expect(porConta[0].categorias.find((c) => c.categoriaId === "mercado")!.restanteEstimado).toBe(100000);
    expect(porConta.map((m) => m.variaveisEstimados)).toEqual([100000, 150000, 150000]);

    const noCartao = projetar(
      base({
        orcamentos,
        lancamentos: [gasto],
        categorias: base().categorias.map((c) => (c.id === "mercado" ? { ...c, contaHabitualId: "nu" } : c)),
      }),
    );
    // março (restante a partir de 16/03) cai todo na fatura de abril;
    // abril: dias 1–3 vão para a fatura de abril, o resto para a de maio
    expect(noCartao[0].variaveisEstimados).toBe(0);
    expect(noCartao[1].variaveisEstimados).toBe(100000 + 15000);
    expect(noCartao[2].variaveisEstimados).toBe(150000 - 15000 + Math.round((150000 * 3) / 31));
  });

  it("aporte planejado sai antes da sobra (Q28) e o realizado abate o planejado", () => {
    const r = projetar(
      base({
        orcamentos: [{ categoriaId: "investimentos", vigencias: [{ aPartirDe: "2027-01", valor: 100000 }] }],
        lancamentos: [
          l({ contaId: "cc", data: "2027-03-08", valor: -40000, natureza: "transferencia", transferenciaId: "a1", categoriaRaizId: "investimentos" }),
          l({ contaId: "inv", data: "2027-03-08", valor: 40000, natureza: "transferencia", transferenciaId: "a1", categoriaRaizId: "investimentos" }),
        ],
      }),
    );
    expect(r[0].aportes).toBe(100000);
    expect(r[0].sobra).toBe(-100000);
    expect(r[0].saldoFinal).toBe(1_000_000 - 60000); // só o que falta aportar
  });
});
