import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import type { Database } from "@/lib/database.types";

/** Cliente Supabase por requisição, com a sessão do usuário (RLS aplicada). */
export async function supabaseServidor() {
  const store = await cookies();
  // o cliente lê o relógio (validade do token): só no momento da requisição
  await io();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // Em Server Components não dá para gravar cookie; o proxy renova a sessão.
          }
        },
      },
    },
  );
}
