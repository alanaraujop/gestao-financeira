"use server";

import { redirect } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase/server";
import type { EstadoAcao } from "@/components/formulario";

export async function entrar(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const db = await supabaseServidor();
  const { error } = await db.auth.signInWithPassword({
    email: String(dados.get("email") ?? ""),
    password: String(dados.get("senha") ?? ""),
  });
  if (error) return { erro: "E-mail ou senha incorretos." };
  redirect("/");
}

export async function sair() {
  const db = await supabaseServidor();
  await db.auth.signOut();
  redirect("/login");
}
