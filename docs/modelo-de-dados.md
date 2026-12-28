# Modelo de Dados — Gestão Financeira

_Base: [PRD.md](../PRD.md). Postgres no Supabase._

## Princípios

1. **Tudo é conta.** As contas correntes, os cartões e as aplicações ficam numa única tabela, `contas`. Assim, toda movimentação acontece em uma conta, e as transferências entre contas (pagamento de fatura, aporte, resgate) seguem um mecanismo só.
2. **Um lançamento por movimento, com sinal.** `valor_centavos` é um `bigint` com sinal, do ponto de vista da conta: negativo é saída, positivo é entrada. Não há `float` em dinheiro.
3. **Transferência são duas pernas.** Dois lançamentos com o mesmo `transferencia_id`, um em cada conta. Elas não contam como despesa nem como receita, com uma exceção: o aporte, que tem a categoria de sistema "Investimentos" para entrar no orçamento.
4. **Previsto e confirmado convivem na mesma tabela.** Fixos, receitas recorrentes e parcelas futuras são gravados como lançamentos `previsto`. Confirmar um deles é mudar o status e, se for o caso, o valor.
5. **O que é derivado não é gravado.** O valor devido de uma fatura, os saldos das contas e a projeção são calculados em views ou funções. O que se grava é só o que o usuário informa ou importa.
6. **Valores com vigência.** Valores de recorrências e de orçamentos são gravados por `a_partir_de` (mês). O valor de um mês M é o da vigência mais recente com `a_partir_de ≤ M`.

## Diagrama

```mermaid
erDiagram
  contas ||--o{ lancamentos : "movimenta"
  contas ||--o{ faturas : "cartão tem"
  contas ||--o{ saldos_informados : "âncoras de saldo"
  faturas ||--o{ lancamentos : "compras / pagamentos"
  categorias ||--o{ categorias : "pai"
  categorias ||--o{ lancamentos : ""
  categorias ||--o{ orcamentos : "vigências"
  recorrencias ||--o{ recorrencia_valores : "vigências"
  recorrencias ||--o{ lancamentos : "gera previstos"
  parcelamentos ||--o{ lancamentos : "gera parcelas"
  importacoes ||--o{ importacao_itens : "staging"
  importacao_itens |o--o| lancamentos : "vira"
  categorias ||--o{ regras_categorizacao : ""
```

## Tabelas

```sql
create type tipo_conta        as enum ('corrente', 'cartao', 'investimento');
create type natureza          as enum ('despesa', 'receita', 'transferencia');
create type status_lancamento as enum ('previsto', 'confirmado');
create type tipo_categoria    as enum ('despesa', 'receita', 'investimento');

-- Categorias: 2 níveis (trigger garante que o pai não tem pai).
create table categorias (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  pai_id    uuid references categorias(id),
  tipo      tipo_categoria not null,
  sistema   boolean not null default false,  -- IOF, Anuidade, Juros, Estornos, Investimentos
  ativa     boolean not null default true,
  ordem     int not null default 0,
  -- Q42: onde costuma ser paga (só nível 1 de despesa). Nulo = conta corrente, sai no próprio mês.
  conta_habitual_id uuid,            -- FK para contas, adicionada depois de criar contas
  unique (pai_id, nome)
);

-- Contas: corrente, cartão ou aplicação.
create table contas (
  id                  uuid primary key default gen_random_uuid(),
  nome                text not null,
  tipo                tipo_conta not null,
  instituicao         text,                       -- 'nubank', 'santander', ...
  ativa               boolean not null default true,
  -- só cartão:
  dia_fechamento      smallint check (dia_fechamento between 1 and 31),
  dia_vencimento      smallint check (dia_vencimento between 1 and 31),
  conta_pagamento_id  uuid references contas(id), -- conta padrão para pagar a fatura
  -- só investimento:
  tipo_aplicacao      text,                       -- 'CDB', 'Tesouro', 'Ações', ...
  check ((tipo = 'cartao') = (dia_fechamento is not null and dia_vencimento is not null))
);

alter table categorias
  add foreign key (conta_habitual_id) references contas(id);

-- Âncoras de saldo: o saldo de hoje no onboarding (corrente e investimento)
-- e as atualizações manuais dos investimentos (isso é o histórico). Não se aplica a cartão.
create table saldos_informados (
  id             uuid primary key default gen_random_uuid(),
  conta_id       uuid not null references contas(id),
  data           date not null,
  saldo_centavos bigint not null,
  unique (conta_id, data)
);

-- Faturas: uma por cartão e mês de vencimento. As datas vêm do cartão, mas podem ser editadas
-- (o banco às vezes desloca o fechamento).
create table faturas (
  id                     uuid primary key default gen_random_uuid(),
  cartao_id              uuid not null references contas(id),
  mes_referencia         date not null check (extract(day from mes_referencia) = 1), -- mês do vencimento
  data_fechamento        date not null,
  data_vencimento        date not null,
  total_arquivo_centavos bigint,          -- total da fatura importada, para a conferência
  unique (cartao_id, mes_referencia)
);

-- Recorrências: fixos e receitas recorrentes.
create table recorrencias (
  id           uuid primary key default gen_random_uuid(),
  descricao    text not null,
  natureza     natureza not null check (natureza in ('despesa', 'receita')),
  categoria_id uuid not null references categorias(id),
  conta_id     uuid not null references contas(id),  -- conta corrente ou cartão
  dia_do_mes   smallint not null check (dia_do_mes between 1 and 31),
  inicio_mes   date not null,
  fim_mes      date                                   -- preenchido quando o fixo é encerrado
);

create table recorrencia_valores (
  recorrencia_id uuid not null references recorrencias(id) on delete cascade,
  a_partir_de    date not null,
  valor_centavos bigint not null check (valor_centavos > 0),
  primary key (recorrencia_id, a_partir_de)
);

-- Parcelamentos: a compra-mãe. As N parcelas são lançamentos.
create table parcelamentos (
  id                   uuid primary key default gen_random_uuid(),
  cartao_id            uuid not null references contas(id),
  descricao            text not null,
  categoria_id         uuid references categorias(id),
  data_compra          date not null,
  valor_total_centavos bigint not null,
  total_parcelas       smallint not null check (total_parcelas >= 2)
);

-- Importações: staging dos arquivos antes da revisão.
create table importacoes (
  id                     uuid primary key default gen_random_uuid(),
  conta_id               uuid not null references contas(id),
  instituicao            text not null,
  formato                text not null check (formato in ('csv', 'ofx')),
  arquivo_nome           text not null,
  fatura_id              uuid references faturas(id),  -- se for uma fatura de cartão
  total_arquivo_centavos bigint,
  status                 text not null default 'revisao' check (status in ('revisao', 'concluida', 'descartada')),
  criado_em              timestamptz not null default now()
);

-- O coração do sistema.
create table lancamentos (
  id                  uuid primary key default gen_random_uuid(),
  conta_id            uuid not null references contas(id),
  data                date not null,        -- data do fato (compra, recebimento, pagamento)
  valor_centavos      bigint not null,      -- com sinal, do ponto de vista da conta
  natureza            natureza not null,
  status              status_lancamento not null default 'confirmado',
  categoria_id        uuid references categorias(id),
  descricao           text not null,
  -- cartão: em compras, a fatura em que caem; em pagamentos, a fatura que eles quitam
  fatura_id           uuid references faturas(id),
  -- transferências (pagamento de fatura, aporte, resgate, entre contas)
  transferencia_id    uuid,
  -- origem: recorrência
  recorrencia_id      uuid references recorrencias(id),
  recorrencia_mes     date,
  editado_manualmente boolean not null default false,
  -- origem: parcelamento
  parcelamento_id     uuid references parcelamentos(id) on delete cascade,
  parcela_numero      smallint,
  -- origem: importação
  importacao_id       uuid references importacoes(id),
  id_externo          text,
  descricao_original  text,
  estabelecimento     text,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),

  unique (conta_id, id_externo),              -- mesmo arquivo importado duas vezes
  unique (recorrencia_id, recorrencia_mes),   -- um previsto por mês
  unique (parcelamento_id, parcela_numero),
  check ((natureza = 'transferencia') = (transferencia_id is not null)),
  check ((parcelamento_id is null) = (parcela_numero is null))
);
-- Trigger: fatura_id é obrigatória se, e somente se, a conta for um cartão.
-- Trigger: as duas pernas de uma transferência somam zero.

create index on lancamentos (conta_id, data);
create index on lancamentos (fatura_id);
create index on lancamentos (categoria_id, data);
create index on lancamentos (estabelecimento);

create table importacao_itens (
  id                       uuid primary key default gen_random_uuid(),
  importacao_id            uuid not null references importacoes(id) on delete cascade,
  data                     date not null,
  valor_centavos           bigint not null,
  descricao_original       text not null,
  id_externo               text,                 -- FITID (OFX) ou hash da linha (CSV)
  estabelecimento          text,                 -- descrição normalizada
  -- sugestões:
  categoria_sugerida_id    uuid references categorias(id),
  origem_sugestao          text check (origem_sugestao in ('regra', 'llm')),
  confianca                real,
  duplicata_de_id          uuid references lancamentos(id),
  parcela_numero           smallint,
  parcela_total            smallint,
  -- decisão do usuário:
  decisao                  text check (decisao in ('importar', 'ignorar', 'mesclar')),
  lancamento_id            uuid references lancamentos(id)  -- resultado
);

-- Orçamento por categoria de nível 1 (inclusive "Investimentos"), com vigência.
create table orcamentos (
  categoria_id   uuid not null references categorias(id),
  a_partir_de    date not null check (extract(day from a_partir_de) = 1),
  valor_centavos bigint not null check (valor_centavos >= 0),
  primary key (categoria_id, a_partir_de)
);

-- Aprendizado da categorização: estabelecimento já visto → categoria, sem LLM.
create table regras_categorizacao (
  estabelecimento text primary key,
  categoria_id    uuid not null references categorias(id),
  usos            int not null default 1,
  atualizado_em   timestamptz not null default now()
);
```

**RLS:** com um único login, todas as tabelas recebem a política `auth.role() = 'authenticated'`. Não há `user_id`.

## Como cada caso se encaixa

| Caso | Como fica gravado |
|---|---|
| Gasto no débito ou Pix | `lancamento` na corrente, `despesa`, valor negativo |
| Compra à vista no cartão | `lancamento` no cartão, `despesa`, negativo, `fatura_id` decidida pela data de fechamento |
| Compra em 6x | 1 `parcelamento` e 6 `lancamentos`. A parcela 1 é `confirmado`, e as parcelas 2 a 6 são `previsto`, cada uma na fatura do mês correspondente. **Q41:** a `data` da parcela k é `data_compra + (k−1) meses`, então cada parcela pesa no orçamento do mês dela |
| Parcela importada "PARC 03/10" | A importação procura o `parcelamento` existente pelo estabelecimento e pelo valor. Se não achar, cria um e gera as parcelas 4 a 10 como `previsto` |
| Estorno | `despesa` com valor **positivo**, na categoria "Estornos" |
| IOF, anuidade, juros | `despesa` no cartão, com a categoria de sistema correspondente |
| Pagamento de fatura | Transferência: perna −X na corrente e perna +X no cartão, com `fatura_id` igual à fatura que está sendo paga |
| Pagamento parcial | O mesmo, com um X menor. O restante aparece sozinho no cálculo do valor devido da fatura seguinte (ver abaixo) |
| Fixo (aluguel) | `recorrencia` mais vigências. O sistema mantém os `previsto` dos próximos 12 meses. Ao mudar uma vigência, ele regera os previstos com `editado_manualmente = false` |
| Salário | O mesmo que o fixo, com `natureza = 'receita'` |
| Aporte | Transferência da corrente para o investimento, as duas pernas com a categoria "Investimentos" |
| Resgate | Transferência do investimento para a corrente, sem categoria (não é receita) |
| Atualizar o saldo de um investimento | Nova linha em `saldos_informados` |
| Onboarding | Uma linha em `saldos_informados` com a data de hoje por conta e investimento, mais a importação dos 3 meses |

## Cálculos derivados (views ou funções)

**Em qual fatura cai uma compra:** se `data ≤ data_fechamento` da fatura do mês de vencimento M, ela vai para M. Se for depois, vai para M+1. A fatura é criada sob demanda, com as datas vindas do cartão.

**Valor devido da fatura N, sem recursão:**
```
devido(N)    = −[ Σ compras/encargos/estornos com fatura ≤ N  +  Σ pagamentos com fatura < N ]
em_aberto(N) = devido(N) − Σ pagamentos com fatura = N
```
Pagar só uma parte joga a diferença naturalmente para N+1. Na conferência, `devido(N)` é comparado com `total_arquivo_centavos`.

**Saldo de uma conta corrente na data d:** parte da âncora mais próxima, A, em `saldos_informados`.
- Se d > A: `A.saldo + Σ confirmados em (A.data, d]`
- Se d < A: `A.saldo − Σ confirmados em (d, A.data]`

É assim que o "saldo de hoje" reconstrói os 3 meses anteriores.

**Saldo de um investimento:** a última âncora ≤ d, mais os aportes e menos os resgates depois dela. O rendimento do período é `saldo_novo − (saldo_anterior + aportes − resgates)`.

**Visão por mês da compra:** soma das `despesa` e `receita` por `categoria` e pelo mês de `data`, sem transferências, exceto a categoria "Investimentos".

**Projeção pelo caixa, mês M:**
```
receitas    = Σ receitas (previstas + confirmadas) nas correntes, com data em M
desp_conta  = Σ despesas nas correntes, com data em M
faturas     = Σ em_aberto(f) das faturas com vencimento em M
var_estim   = Σ dos restantes(cat, M′) cujo dinheiro sai em M (ver abaixo)
aporte      = max(orçado(Investimentos, M), aportes realizados em M)
sobra(M)    = receitas − desp_conta − faturas − var_estim − aporte
saldo_fim(M)= saldo_fim(M−1) + sobra(M)        -- parte do saldo de hoje
```
Ao lado do orçado, aparece a média dos 3 últimos meses fechados de cada categoria.

**Variáveis estimados e o mês em que o dinheiro sai (Q42):**
- `restante(cat, M) = max(0, orçado(cat, M) − já lançado(cat, M))`, por categoria de despesa de nível 1.
- Se `conta_habitual_id` for nulo ou uma conta corrente, o restante sai no próprio mês M.
- Se for um cartão, o restante é distribuído **proporcionalmente aos dias** do mês. A parte das compras feitas até o dia de fechamento vai para a fatura que fecha em M, e o resto vai para a fatura seguinte. Cada fatura sai no caixa do mês do seu vencimento.
- No mês atual, a proporção usa só os dias que ainda faltam.

## Decisões refletidas aqui

- **Q41 (a):** parcelas contam no orçamento do mês de cada parcela.
- **Q42 (c):** cada categoria pode ter uma forma de pagamento habitual (conta ou cartão), que define em que mês os variáveis estimados saem no caixa.
