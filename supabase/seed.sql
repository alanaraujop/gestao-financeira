-- Categorias padrão (editáveis). Rodado em `supabase db reset`.

create temporary table _cat (pai text, nome text, tipo tipo_categoria, sistema boolean default false);

insert into _cat (pai, nome, tipo, sistema) values
  -- despesas
  (null, 'Moradia', 'despesa', false),
    ('Moradia', 'Aluguel ou financiamento', 'despesa', false),
    ('Moradia', 'Condomínio', 'despesa', false),
    ('Moradia', 'Energia', 'despesa', false),
    ('Moradia', 'Água', 'despesa', false),
    ('Moradia', 'Gás', 'despesa', false),
    ('Moradia', 'Internet e telefone', 'despesa', false),
    ('Moradia', 'Manutenção', 'despesa', false),
  (null, 'Mercado', 'despesa', false),
    ('Mercado', 'Supermercado', 'despesa', false),
    ('Mercado', 'Feira', 'despesa', false),
    ('Mercado', 'Padaria', 'despesa', false),
  (null, 'Alimentação fora', 'despesa', false),
    ('Alimentação fora', 'Restaurante', 'despesa', false),
    ('Alimentação fora', 'Delivery', 'despesa', false),
    ('Alimentação fora', 'Lanches e café', 'despesa', false),
  (null, 'Transporte', 'despesa', false),
    ('Transporte', 'Combustível', 'despesa', false),
    ('Transporte', 'App de transporte', 'despesa', false),
    ('Transporte', 'Transporte público', 'despesa', false),
    ('Transporte', 'Estacionamento e pedágio', 'despesa', false),
    ('Transporte', 'Manutenção do veículo', 'despesa', false),
    ('Transporte', 'IPVA e seguro', 'despesa', false),
  (null, 'Saúde', 'despesa', false),
    ('Saúde', 'Plano de saúde', 'despesa', false),
    ('Saúde', 'Farmácia', 'despesa', false),
    ('Saúde', 'Consultas e exames', 'despesa', false),
  (null, 'Educação', 'despesa', false),
    ('Educação', 'Cursos', 'despesa', false),
    ('Educação', 'Escola', 'despesa', false),
    ('Educação', 'Livros e material', 'despesa', false),
  (null, 'Assinaturas', 'despesa', false),
    ('Assinaturas', 'Streaming', 'despesa', false),
    ('Assinaturas', 'Apps e software', 'despesa', false),
  (null, 'Lazer', 'despesa', false),
    ('Lazer', 'Viagens', 'despesa', false),
    ('Lazer', 'Passeios e eventos', 'despesa', false),
    ('Lazer', 'Hobbies', 'despesa', false),
  (null, 'Compras', 'despesa', false),
    ('Compras', 'Roupas e calçados', 'despesa', false),
    ('Compras', 'Casa e decoração', 'despesa', false),
    ('Compras', 'Eletrônicos', 'despesa', false),
  (null, 'Cuidados pessoais', 'despesa', false),
    ('Cuidados pessoais', 'Beleza', 'despesa', false),
    ('Cuidados pessoais', 'Academia e esportes', 'despesa', false),
  (null, 'Pets', 'despesa', false),
  (null, 'Presentes e doações', 'despesa', false),
  (null, 'Impostos e tarifas', 'despesa', false),
    ('Impostos e tarifas', 'Impostos', 'despesa', false),
    ('Impostos e tarifas', 'Tarifas bancárias', 'despesa', false),
  (null, 'Encargos de cartão', 'despesa', true),
    ('Encargos de cartão', 'IOF', 'despesa', true),
    ('Encargos de cartão', 'Anuidade', 'despesa', true),
    ('Encargos de cartão', 'Juros e multas', 'despesa', true),
  (null, 'Estornos', 'despesa', true),
  (null, 'Outros gastos', 'despesa', false),
  -- receitas
  (null, 'Salário', 'receita', false),
  (null, 'Renda extra', 'receita', false),
  (null, 'Reembolsos', 'receita', false),
  (null, 'Outras receitas', 'receita', false),
  -- investimentos
  (null, 'Investimentos', 'investimento', true);

insert into categorias (nome, tipo, sistema, ordem)
  select nome, tipo, sistema, row_number() over ()
  from _cat where pai is null;

insert into categorias (nome, pai_id, tipo, sistema, ordem)
  select c.nome, p.id, c.tipo, c.sistema, row_number() over ()
  from _cat c join categorias p on p.nome = c.pai and p.pai_id is null
  where c.pai is not null;

drop table _cat;

-- Usuário local de desenvolvimento (só no Supabase local; em produção o usuário é
-- criado pelo painel do Supabase, já que o cadastro público está desligado).
-- Login: casa@local.dev / senha-local
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values (
  '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
  'casa@local.dev', crypt('senha-local', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  select gen_random_uuid(), id, id::text,
         jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
         'email', now(), now(), now()
  from auth.users where email = 'casa@local.dev';
