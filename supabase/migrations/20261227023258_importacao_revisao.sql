-- Campos da revisão de importação: o que o item é (no extrato de conta, nem tudo
-- é gasto ou receita) e para qual conta vai quando é transferência.
alter table importacao_itens
  add column tipo_sugerido text check (tipo_sugerido in ('gasto', 'receita', 'pagamento_fatura', 'aporte', 'resgate')),
  add column tipo text check (tipo in ('gasto', 'receita', 'pagamento_fatura', 'aporte', 'resgate')),
  add column destino_conta_id uuid references contas(id),
  add column categoria_id uuid references categorias(id),
  add column parcelamento_existente_id uuid references parcelamentos(id) on delete set null,
  add column ordem int not null default 0;

alter table importacoes
  add column usou_llm boolean not null default false,
  add column aviso text;
