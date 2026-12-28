-- Esquema inicial: ver docs/modelo-de-dados.md
-- Dinheiro sempre em centavos (bigint). Meses sempre como date no dia 1.

create type tipo_conta        as enum ('corrente', 'cartao', 'investimento');
create type natureza          as enum ('despesa', 'receita', 'transferencia');
create type status_lancamento as enum ('previsto', 'confirmado');
create type tipo_categoria    as enum ('despesa', 'receita', 'investimento');

create function primeiro_dia(d date) returns boolean
  language sql immutable as $$ select extract(day from d) = 1 $$;

-- ---------------------------------------------------------------------------
-- Categorias (2 níveis)
-- ---------------------------------------------------------------------------
create table categorias (
  id                uuid primary key default gen_random_uuid(),
  nome              text not null,
  pai_id            uuid references categorias(id),
  tipo              tipo_categoria not null,
  sistema           boolean not null default false,
  ativa             boolean not null default true,
  ordem             int not null default 0,
  conta_habitual_id uuid,           -- Q42; FK adicionada após contas
  unique nulls not distinct (pai_id, nome)
);

create function categorias_valida_nivel() returns trigger
  language plpgsql as $$
declare
  pai categorias;
begin
  if new.pai_id is null then
    return new;
  end if;
  select * into pai from categorias where id = new.pai_id;
  if pai.pai_id is not null then
    raise exception 'Categorias têm no máximo dois níveis';
  end if;
  if pai.tipo <> new.tipo then
    raise exception 'Subcategoria deve ter o mesmo tipo da categoria pai';
  end if;
  if new.conta_habitual_id is not null then
    raise exception 'Forma de pagamento habitual só em categoria de primeiro nível';
  end if;
  return new;
end $$;

create trigger categorias_valida_nivel
  before insert or update on categorias
  for each row execute function categorias_valida_nivel();

-- ---------------------------------------------------------------------------
-- Contas: corrente, cartão, investimento
-- ---------------------------------------------------------------------------
create table contas (
  id                 uuid primary key default gen_random_uuid(),
  nome               text not null unique,
  tipo               tipo_conta not null,
  instituicao        text,
  ativa              boolean not null default true,
  dia_fechamento     smallint check (dia_fechamento between 1 and 31),
  dia_vencimento     smallint check (dia_vencimento between 1 and 31),
  conta_pagamento_id uuid references contas(id),
  tipo_aplicacao     text,
  criado_em          timestamptz not null default now(),
  check ((tipo = 'cartao') = (dia_fechamento is not null and dia_vencimento is not null)),
  check (tipo = 'cartao' or conta_pagamento_id is null),
  check (tipo = 'investimento' or tipo_aplicacao is null)
);

alter table categorias
  add constraint categorias_conta_habitual_fk
  foreign key (conta_habitual_id) references contas(id);

-- Âncoras de saldo (onboarding e atualizações manuais de investimento)
create table saldos_informados (
  id             uuid primary key default gen_random_uuid(),
  conta_id       uuid not null references contas(id) on delete cascade,
  data           date not null,
  saldo_centavos bigint not null,
  unique (conta_id, data)
);

create function saldos_informados_valida_conta() returns trigger
  language plpgsql as $$
begin
  if (select tipo from contas where id = new.conta_id) = 'cartao' then
    raise exception 'Cartão não tem saldo informado: o valor devido é calculado pelas faturas';
  end if;
  return new;
end $$;

create trigger saldos_informados_valida_conta
  before insert or update on saldos_informados
  for each row execute function saldos_informados_valida_conta();

-- ---------------------------------------------------------------------------
-- Faturas
-- ---------------------------------------------------------------------------
create table faturas (
  id                     uuid primary key default gen_random_uuid(),
  cartao_id              uuid not null references contas(id) on delete cascade,
  mes_referencia         date not null check (primeiro_dia(mes_referencia)),
  data_fechamento        date not null,
  data_vencimento        date not null,
  total_arquivo_centavos bigint,
  unique (cartao_id, mes_referencia),
  check (data_fechamento <= data_vencimento)
);

-- ---------------------------------------------------------------------------
-- Recorrências (fixos e receitas recorrentes)
-- ---------------------------------------------------------------------------
create table recorrencias (
  id           uuid primary key default gen_random_uuid(),
  descricao    text not null,
  natureza     natureza not null check (natureza in ('despesa', 'receita')),
  categoria_id uuid not null references categorias(id),
  conta_id     uuid not null references contas(id),
  dia_do_mes   smallint not null check (dia_do_mes between 1 and 31),
  inicio_mes   date not null check (primeiro_dia(inicio_mes)),
  fim_mes      date check (primeiro_dia(fim_mes)),
  criado_em    timestamptz not null default now(),
  check (fim_mes is null or fim_mes >= inicio_mes)
);

create table recorrencia_valores (
  recorrencia_id uuid not null references recorrencias(id) on delete cascade,
  a_partir_de    date not null check (primeiro_dia(a_partir_de)),
  valor_centavos bigint not null check (valor_centavos > 0),
  primary key (recorrencia_id, a_partir_de)
);

-- ---------------------------------------------------------------------------
-- Parcelamentos
-- ---------------------------------------------------------------------------
create table parcelamentos (
  id                   uuid primary key default gen_random_uuid(),
  cartao_id            uuid not null references contas(id),
  descricao            text not null,
  categoria_id         uuid references categorias(id),
  data_compra          date not null,
  valor_total_centavos bigint not null check (valor_total_centavos > 0),
  total_parcelas       smallint not null check (total_parcelas >= 2)
);

-- ---------------------------------------------------------------------------
-- Importações (cabeçalho)
-- ---------------------------------------------------------------------------
create table importacoes (
  id                     uuid primary key default gen_random_uuid(),
  conta_id               uuid not null references contas(id),
  instituicao            text not null,
  formato                text not null check (formato in ('csv', 'ofx')),
  arquivo_nome           text not null,
  fatura_id              uuid references faturas(id),
  total_arquivo_centavos bigint,
  status                 text not null default 'revisao'
                         check (status in ('revisao', 'concluida', 'descartada')),
  criado_em              timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Lançamentos
-- ---------------------------------------------------------------------------
create table lancamentos (
  id                  uuid primary key default gen_random_uuid(),
  conta_id            uuid not null references contas(id),
  data                date not null,
  valor_centavos      bigint not null,
  natureza            natureza not null,
  status              status_lancamento not null default 'confirmado',
  categoria_id        uuid references categorias(id),
  descricao           text not null,
  fatura_id           uuid references faturas(id),
  transferencia_id    uuid,
  recorrencia_id      uuid references recorrencias(id) on delete set null,
  recorrencia_mes     date check (primeiro_dia(recorrencia_mes)),
  editado_manualmente boolean not null default false,
  parcelamento_id     uuid references parcelamentos(id) on delete cascade,
  parcela_numero      smallint,
  importacao_id       uuid references importacoes(id) on delete set null,
  id_externo          text,
  descricao_original  text,
  estabelecimento     text,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),

  unique (conta_id, id_externo),
  unique (recorrencia_id, recorrencia_mes),
  unique (parcelamento_id, parcela_numero),
  check ((natureza = 'transferencia') = (transferencia_id is not null)),
  check ((parcelamento_id is null) = (parcela_numero is null)),
  check ((recorrencia_id is null) or (recorrencia_mes is not null)),
  check (valor_centavos <> 0)
);

create index lancamentos_conta_data_idx      on lancamentos (conta_id, data);
create index lancamentos_fatura_idx          on lancamentos (fatura_id);
create index lancamentos_categoria_data_idx  on lancamentos (categoria_id, data);
create index lancamentos_estabelecimento_idx on lancamentos (estabelecimento);
create index lancamentos_transferencia_idx   on lancamentos (transferencia_id);

-- fatura_id obrigatória se e somente se a conta for cartão
create function lancamentos_valida_fatura() returns trigger
  language plpgsql as $$
declare
  t tipo_conta;
begin
  select tipo into t from contas where id = new.conta_id;
  if (t = 'cartao') and new.fatura_id is null then
    raise exception 'Lançamento em cartão precisa de fatura';
  end if;
  if (t <> 'cartao') and new.fatura_id is not null then
    raise exception 'Só lançamentos em cartão têm fatura';
  end if;
  if new.fatura_id is not null
     and (select cartao_id from faturas where id = new.fatura_id) <> new.conta_id then
    raise exception 'A fatura pertence a outro cartão';
  end if;
  new.atualizado_em := now();
  return new;
end $$;

create trigger lancamentos_valida_fatura
  before insert or update on lancamentos
  for each row execute function lancamentos_valida_fatura();

-- As pernas de uma transferência somam zero (checado no fim da transação)
create function lancamentos_valida_transferencia() returns trigger
  language plpgsql as $$
declare
  tid uuid := coalesce(new.transferencia_id, old.transferencia_id);
  soma bigint;
  pernas int;
begin
  if tid is null then
    return null;
  end if;
  select coalesce(sum(valor_centavos), 0), count(*) into soma, pernas
    from lancamentos where transferencia_id = tid;
  if pernas > 0 and (pernas <> 2 or soma <> 0) then
    raise exception 'Transferência % deve ter duas pernas que somam zero (pernas=%, soma=%)',
      tid, pernas, soma;
  end if;
  return null;
end $$;

create constraint trigger lancamentos_valida_transferencia
  after insert or update or delete on lancamentos
  deferrable initially deferred
  for each row execute function lancamentos_valida_transferencia();

-- ---------------------------------------------------------------------------
-- Itens de importação (staging)
-- ---------------------------------------------------------------------------
create table importacao_itens (
  id                    uuid primary key default gen_random_uuid(),
  importacao_id         uuid not null references importacoes(id) on delete cascade,
  data                  date not null,
  valor_centavos        bigint not null,
  descricao_original    text not null,
  id_externo            text,
  estabelecimento       text,
  categoria_sugerida_id uuid references categorias(id),
  origem_sugestao       text check (origem_sugestao in ('regra', 'llm')),
  confianca             real,
  duplicata_de_id       uuid references lancamentos(id) on delete set null,
  parcela_numero        smallint,
  parcela_total         smallint,
  decisao               text check (decisao in ('importar', 'ignorar', 'mesclar')),
  lancamento_id         uuid references lancamentos(id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Orçamentos (vigência por categoria de nível 1)
-- ---------------------------------------------------------------------------
create table orcamentos (
  categoria_id   uuid not null references categorias(id) on delete cascade,
  a_partir_de    date not null check (primeiro_dia(a_partir_de)),
  valor_centavos bigint not null check (valor_centavos >= 0),
  primary key (categoria_id, a_partir_de)
);

create function orcamentos_valida_categoria() returns trigger
  language plpgsql as $$
begin
  if (select pai_id from categorias where id = new.categoria_id) is not null then
    raise exception 'Orçamento só em categoria de primeiro nível';
  end if;
  return new;
end $$;

create trigger orcamentos_valida_categoria
  before insert or update on orcamentos
  for each row execute function orcamentos_valida_categoria();

-- ---------------------------------------------------------------------------
-- Regras de categorização aprendidas
-- ---------------------------------------------------------------------------
create table regras_categorizacao (
  estabelecimento text primary key,
  categoria_id    uuid not null references categorias(id) on delete cascade,
  usos            int not null default 1,
  atualizado_em   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RLS: login único; qualquer usuário autenticado acessa tudo.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'categorias', 'contas', 'saldos_informados', 'faturas', 'recorrencias',
    'recorrencia_valores', 'parcelamentos', 'importacoes', 'lancamentos',
    'importacao_itens', 'orcamentos', 'regras_categorizacao'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I for all to authenticated using (true) with check (true)',
      t || '_autenticado', t);
  end loop;
end $$;
