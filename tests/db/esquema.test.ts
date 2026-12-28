import { describe, it, expect, beforeEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { criarBanco } from "./banco";

let db: PGlite;

async function um<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<T>(sql, params);
  return r.rows[0];
}

async function cat(nome: string) {
  return (await um<{ id: string }>(`select id from categorias where nome = $1`, [nome])).id;
}

beforeEach(async () => {
  db = await criarBanco();
});

describe("categorias", () => {
  it("carrega as categorias padrão em dois níveis", async () => {
    const { n } = await um<{ n: number }>(
      `select count(*)::int n from categorias c join categorias p on p.id = c.pai_id where p.pai_id is not null`,
    );
    expect(n).toBe(0);
    const { total } = await um<{ total: number }>(`select count(*)::int total from categorias`);
    expect(total).toBeGreaterThan(50);
  });

  it("recusa terceiro nível", async () => {
    const sub = await cat("Supermercado");
    await expect(
      db.query(`insert into categorias (nome, pai_id, tipo) values ('X', $1, 'despesa')`, [sub]),
    ).rejects.toThrow(/dois níveis/);
  });

  it("recusa orçamento em subcategoria", async () => {
    const sub = await cat("Supermercado");
    await expect(
      db.query(`insert into orcamentos values ($1, '2027-01-01', 100000)`, [sub]),
    ).rejects.toThrow(/primeiro nível/);
  });
});

describe("contas e lançamentos", () => {
  let corrente: string;
  let cartao: string;
  let fatura: string;

  beforeEach(async () => {
    corrente = (await um<{ id: string }>(
      `insert into contas (nome, tipo, instituicao) values ('Nubank conta', 'corrente', 'nubank') returning id`,
    )).id;
    cartao = (await um<{ id: string }>(
      `insert into contas (nome, tipo, instituicao, dia_fechamento, dia_vencimento, conta_pagamento_id)
       values ('Nubank cartão', 'cartao', 'nubank', 3, 10, $1) returning id`,
      [corrente],
    )).id;
    fatura = (await um<{ id: string }>(
      `insert into faturas (cartao_id, mes_referencia, data_fechamento, data_vencimento)
       values ($1, '2027-02-01', '2027-02-03', '2027-02-10') returning id`,
      [cartao],
    )).id;
  });

  it("exige dias de fechamento e vencimento em cartão", async () => {
    await expect(
      db.query(`insert into contas (nome, tipo) values ('Sem datas', 'cartao')`),
    ).rejects.toThrow();
  });

  it("exige fatura em lançamento de cartão e recusa em conta corrente", async () => {
    const mercado = await cat("Mercado");
    await expect(
      db.query(
        `insert into lancamentos (conta_id, data, valor_centavos, natureza, categoria_id, descricao)
         values ($1, '2027-01-20', -5000, 'despesa', $2, 'Mercado')`,
        [cartao, mercado],
      ),
    ).rejects.toThrow(/precisa de fatura/);
    await expect(
      db.query(
        `insert into lancamentos (conta_id, data, valor_centavos, natureza, categoria_id, descricao, fatura_id)
         values ($1, '2027-01-20', -5000, 'despesa', $2, 'Mercado', $3)`,
        [corrente, mercado, fatura],
      ),
    ).rejects.toThrow(/Só lançamentos em cartão/);
  });

  it("aceita pagamento de fatura como transferência com duas pernas que somam zero", async () => {
    await db.transaction(async (tx) => {
      await tx.query(
        `insert into lancamentos (conta_id, data, valor_centavos, natureza, descricao, transferencia_id, fatura_id)
         values ($1, '2027-02-10', -30000, 'transferencia', 'Pagamento fatura', '22222222-2222-2222-2222-222222222222', null),
                ($2, '2027-02-10',  30000, 'transferencia', 'Pagamento fatura', '22222222-2222-2222-2222-222222222222', $3)`,
        [corrente, cartao, fatura],
      );
    });
    const { n } = await um<{ n: number }>(
      `select count(*)::int n from lancamentos where transferencia_id = '22222222-2222-2222-2222-222222222222'`,
    );
    expect(n).toBe(2);
  });

  it("recusa transferência desbalanceada", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          `insert into lancamentos (conta_id, data, valor_centavos, natureza, descricao, transferencia_id)
           values ($1, '2027-02-10', -30000, 'transferencia', 'Aporte', '33333333-3333-3333-3333-333333333333')`,
          [corrente],
        );
      }),
    ).rejects.toThrow(/duas pernas/);
  });

  it("recusa saldo informado em cartão", async () => {
    await expect(
      db.query(`insert into saldos_informados (conta_id, data, saldo_centavos) values ($1, '2027-01-01', 0)`, [cartao]),
    ).rejects.toThrow(/Cartão não tem saldo/);
  });

  it("não deixa uma recorrência gerar dois previstos no mesmo mês", async () => {
    const aluguel = await cat("Moradia");
    const { id } = await um<{ id: string }>(
      `insert into recorrencias (descricao, natureza, categoria_id, conta_id, dia_do_mes, inicio_mes)
       values ('Aluguel', 'despesa', $1, $2, 5, '2027-01-01') returning id`,
      [aluguel, corrente],
    );
    const ins = `insert into lancamentos (conta_id, data, valor_centavos, natureza, status, categoria_id, descricao, recorrencia_id, recorrencia_mes)
                 values ($1, '2027-01-05', -200000, 'despesa', 'previsto', $2, 'Aluguel', $3, '2027-01-01')`;
    await db.query(ins, [corrente, aluguel, id]);
    await expect(db.query(ins, [corrente, aluguel, id])).rejects.toThrow();
  });
});
