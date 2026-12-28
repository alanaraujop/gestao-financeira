# Gestão Financeira

Orçamento e projeção de 12 meses das finanças da casa. Requisitos em [PRD.md](PRD.md) e modelo de dados em [docs/modelo-de-dados.md](docs/modelo-de-dados.md).

## Rodar localmente

Pré-requisitos: Node 22+, pnpm e um Docker rodando (OrbStack ou Docker Desktop).

```bash
pnpm install
pnpm db:start        # sobe o Supabase local (migrations + categorias padrão)
cp .env.example .env.local   # preencha a chave publishable que o db:start imprime
pnpm dev             # http://localhost:3000
```

Login local: `casa@local.dev` / `senha-local` (criado pelo `supabase/seed.sql`).

| Comando | O que faz |
|---|---|
| `pnpm test` | testes das regras (`src/dominio`) e do esquema SQL (PGlite, sem Docker) |
| `pnpm db:reset` | recria o banco local do zero: migrations + seed |
| `pnpm db:types` | regenera `src/lib/database.types.ts` depois de mudar o esquema |
| `pnpm exec supabase migration new <nome>` | nova migration |

## Organização

- `src/dominio/` — regras puras, sem banco: faturas, parcelas, recorrências, saldos, projeção
- `src/lib/dados.ts` — leitura do banco e sincronização dos previstos dos fixos
- `src/app/(app)/acoes.ts` — gravações (Server Actions)
- `supabase/migrations/` — esquema; `supabase/seed.sql` — categorias padrão e usuário local
