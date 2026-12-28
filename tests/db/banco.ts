// Sobe um Postgres em memória (PGlite) com as migrations do Supabase aplicadas.
// Permite testar o esquema sem Docker.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(__dirname, "..", "..", "supabase");

export async function criarBanco({ comCategorias = true } = {}) {
  const db = new PGlite();
  // Papéis que o Supabase cria e as políticas de RLS referenciam.
  await db.exec(`create role authenticated; create role anon;`);

  const pasta = join(RAIZ, "migrations");
  for (const arquivo of readdirSync(pasta).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(pasta, arquivo), "utf8"));
  }

  if (comCategorias) {
    // Só a parte de categorias do seed: a parte de auth.users depende do Supabase.
    const seed = readFileSync(join(RAIZ, "seed.sql"), "utf8");
    await db.exec(seed.split("-- Usuário local de desenvolvimento")[0]);
  }
  return db;
}
