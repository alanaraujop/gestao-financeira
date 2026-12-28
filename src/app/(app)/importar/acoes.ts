"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoAcao } from "@/components/formulario";
import { supabaseServidor } from "@/lib/supabase/server";
import { concluirImportacao, decodificar, ErroImportacao, prepararImportacao, type DecisaoItem } from "@/lib/importacao";
import type { TipoItem } from "@/lib/categorizador";

const TIPOS: TipoItem[] = ["gasto", "receita", "pagamento_fatura", "aporte", "resgate"];

function mensagem(e: unknown) {
  if (e instanceof ErroImportacao) return e.message;
  console.error(e);
  return "Não foi possível processar o arquivo. Veja os detalhes no log do servidor.";
}

export async function enviarArquivo(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const arquivo = dados.get("arquivo");
  const contaId = String(dados.get("conta_id") ?? "");
  const mes = String(dados.get("mes_fatura") ?? "");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha um arquivo OFX ou CSV." };
  if (!contaId) return { erro: "Escolha a conta ou o cartão do arquivo." };
  let id: string;
  try {
    const db = await supabaseServidor();
    id = await prepararImportacao(db, {
      contaId,
      arquivoNome: arquivo.name,
      conteudo: decodificar(await arquivo.arrayBuffer()),
      mesFatura: /^\d{4}-\d{2}$/.test(mes) ? mes : null,
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  redirect(`/importar/${id}`);
}

export async function concluir(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const importacaoId = String(dados.get("importacao_id"));
  const decisoes = new Map<string, DecisaoItem>();
  for (const [chave, valor] of dados.entries()) {
    const m = chave.match(/^decisao_(.+)$/);
    if (!m) continue;
    const id = m[1];
    const tipo = String(dados.get(`tipo_${id}`) ?? "gasto") as TipoItem;
    decisoes.set(id, {
      decisao: valor === "ignorar" ? "ignorar" : valor === "mesclar" ? "mesclar" : "importar",
      categoriaId: String(dados.get(`categoria_${id}`) ?? "") || null,
      tipo: TIPOS.includes(tipo) ? tipo : "gasto",
      destinoId: String(dados.get(`destino_${id}`) ?? "") || null,
    });
  }
  let destino: string;
  try {
    const db = await supabaseServidor();
    await concluirImportacao(db, importacaoId, decisoes);
    const { data: imp } = await db.from("importacoes").select("conta_id, fatura_id, contas(tipo)").eq("id", importacaoId).single();
    destino = imp?.fatura_id ? `/cartoes?cartao=${imp.conta_id}&fatura=${imp.fatura_id}` : "/lancamentos";
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath("/", "layout");
  redirect(destino);
}

export async function descartar(dados: FormData) {
  const db = await supabaseServidor();
  await db.from("importacoes").update({ status: "descartada" }).eq("id", String(dados.get("importacao_id"))).eq("status", "revisao");
  revalidatePath("/importar");
  redirect("/importar");
}
