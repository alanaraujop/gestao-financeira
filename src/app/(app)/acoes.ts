"use server";

import { revalidatePath } from "next/cache";
import type { EstadoAcao } from "@/components/formulario";
import { supabaseServidor } from "@/lib/supabase/server";
import { criarParcelamento, garantirFatura, realocarComprasDoCartao, sincronizarRecorrencias } from "@/lib/dados";
import { hojeSP, lerReais } from "@/lib/dinheiro";

class ErroValidacao extends Error {}

function texto(dados: FormData, campo: string, obrigatorio = true): string {
  const v = String(dados.get(campo) ?? "").trim();
  if (obrigatorio && !v) throw new ErroValidacao(`Preencha o campo "${campo}".`);
  return v;
}

function reais(dados: FormData, campo: string, { positivo = true } = {}): number {
  const v = lerReais(String(dados.get(campo) ?? ""));
  if (v === null) throw new ErroValidacao("Valor inválido. Use, por exemplo, 1.234,56.");
  if (positivo && v <= 0) throw new ErroValidacao("O valor precisa ser maior que zero.");
  return v;
}

/** "2027-03" (input type=month) → "2027-03-01" */
function mesCampo(dados: FormData, campo: string): string {
  const v = texto(dados, campo);
  if (!/^\d{4}-\d{2}$/.test(v)) throw new ErroValidacao("Mês inválido.");
  return `${v}-01`;
}

function dataCampo(dados: FormData, campo: string): string {
  const v = texto(dados, campo);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ErroValidacao("Data inválida.");
  return v;
}

async function executar(fn: () => Promise<void>): Promise<EstadoAcao> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof ErroValidacao) return { erro: e.message };
    console.error(e);
    return { erro: e instanceof Error ? e.message : "Não foi possível salvar." };
  }
  revalidatePath("/", "layout");
  return { ok: Date.now() };
}

function checar(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export async function criarConta(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const tipo = texto(dados, "tipo") as "corrente" | "investimento";
    if (tipo !== "corrente" && tipo !== "investimento") throw new ErroValidacao("Tipo de conta inválido.");
    const saldo = reais(dados, "saldo", { positivo: false });
    const { data: conta, error } = await db
      .from("contas")
      .insert({
        nome: texto(dados, "nome"),
        tipo,
        instituicao: texto(dados, "instituicao", false) || null,
        tipo_aplicacao: tipo === "investimento" ? texto(dados, "tipo_aplicacao", false) || null : null,
      })
      .select("id")
      .single();
    if (error?.code === "23505") throw new ErroValidacao("Já existe uma conta com esse nome.");
    checar(error);
    // Q40: saldo de hoje é a âncora
    checar((await db.from("saldos_informados").insert({ conta_id: conta!.id, data: hojeSP(), saldo_centavos: saldo })).error);
  });
}

export async function informarSaldo(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const { error } = await db.from("saldos_informados").upsert(
      {
        conta_id: texto(dados, "conta_id"),
        data: dataCampo(dados, "data"),
        saldo_centavos: reais(dados, "saldo", { positivo: false }),
      },
      { onConflict: "conta_id,data" },
    );
    checar(error);
  });
}

/** Aporte (corrente → investimento) ou resgate (investimento → corrente). */
export async function transferirInvestimento(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const sentido = texto(dados, "sentido");
    const corrente = texto(dados, "conta_corrente_id");
    const investimento = texto(dados, "investimento_id");
    const valor = reais(dados, "valor");
    const data = dataCampo(dados, "data");
    const { data: cat } = await db
      .from("categorias")
      .select("id")
      .eq("tipo", "investimento")
      .is("pai_id", null)
      .limit(1)
      .single();
    const ehAporte = sentido === "aporte";
    const transferencia_id = crypto.randomUUID();
    const comum = {
      data,
      natureza: "transferencia" as const,
      transferencia_id,
      // aporte entra no orçamento (Q28); resgate não é receita (Q35)
      categoria_id: ehAporte ? cat?.id ?? null : null,
      descricao: ehAporte ? "Aporte" : "Resgate",
    };
    const { error } = await db.from("lancamentos").insert([
      { ...comum, conta_id: corrente, valor_centavos: ehAporte ? -valor : valor },
      { ...comum, conta_id: investimento, valor_centavos: ehAporte ? valor : -valor },
    ]);
    checar(error);
  });
}

// ---------------------------------------------------------------------------
// Lançamentos
// ---------------------------------------------------------------------------

export async function criarLancamento(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const natureza = texto(dados, "natureza") as "despesa" | "receita";
    if (natureza !== "despesa" && natureza !== "receita") throw new ErroValidacao("Tipo inválido.");
    const valor = reais(dados, "valor");
    const categoria = texto(dados, "categoria_id");
    const contaId = texto(dados, "conta_id");
    const data = dataCampo(dados, "data");
    const { data: catRow } = await db.from("categorias").select("nome").eq("id", categoria).single();
    const descricao = texto(dados, "descricao", false) || catRow?.nome || "Lançamento";
    const { data: conta, error: e0 } = await db.from("contas").select("tipo").eq("id", contaId).single();
    checar(e0);
    const sinal = natureza === "despesa" ? -1 : 1;

    if (conta!.tipo !== "cartao") {
      checar(
        (await db.from("lancamentos").insert({
          conta_id: contaId, data, valor_centavos: sinal * valor, natureza, status: "confirmado",
          categoria_id: categoria, descricao,
        })).error,
      );
      return;
    }

    const parcelas = Number(String(dados.get("parcelas") ?? "1")) || 1;
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 48) {
      throw new ErroValidacao("Número de parcelas deve ser de 1 a 48.");
    }
    if (parcelas === 1) {
      checar(
        (await db.from("lancamentos").insert({
          conta_id: contaId, data, valor_centavos: sinal * valor, natureza, status: "confirmado",
          categoria_id: categoria, descricao, fatura_id: await garantirFatura(db, contaId, data),
        })).error,
      );
      return;
    }
    if (natureza !== "despesa") throw new ErroValidacao("Só compras podem ser parceladas.");
    await criarParcelamento(db, { cartaoId: contaId, descricao, categoriaId: categoria, dataCompra: data, valorTotal: valor, parcelas });
  });
}

/** Confirma um previsto, opcionalmente com o valor real (ex.: conta de luz). */
export async function confirmarLancamento(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const id = texto(dados, "id");
    const { data: atual, error } = await db.from("lancamentos").select("valor_centavos, natureza").eq("id", id).single();
    checar(error);
    const informado = String(dados.get("valor") ?? "").trim();
    const update: { status: "confirmado"; valor_centavos?: number; editado_manualmente?: boolean } = {
      status: "confirmado",
    };
    if (informado) {
      const v = reais(dados, "valor");
      const comSinal = atual!.natureza === "despesa" ? -v : v;
      if (comSinal !== atual!.valor_centavos) {
        update.valor_centavos = comSinal;
        update.editado_manualmente = true;
      }
    }
    checar((await db.from("lancamentos").update(update).eq("id", id)).error);
  });
}

export async function excluirLancamento(dados: FormData) {
  const db = await supabaseServidor();
  const id = String(dados.get("id"));
  const { data } = await db
    .from("lancamentos")
    .select("transferencia_id, recorrencia_id, parcelamento_id")
    .eq("id", id)
    .single();
  if (data?.parcelamento_id) {
    // excluir uma parcela exclui a compra parcelada inteira (as parcelas caem em cascata)
    checar((await db.from("parcelamentos").delete().eq("id", data.parcelamento_id)).error);
    revalidatePath("/", "layout");
    return;
  }
  if (data?.recorrencia_id) {
    // a sincronização recriaria o previsto: para fixos, ajuste o valor ou encerre o fixo
    throw new Error("Lançamentos de fixos não podem ser excluídos; encerre ou ajuste o fixo.");
  }
  const filtro = data?.transferencia_id
    ? db.from("lancamentos").delete().eq("transferencia_id", data.transferencia_id) // apaga as duas pernas
    : db.from("lancamentos").delete().eq("id", id);
  checar((await filtro).error);
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Fixos e receitas recorrentes
// ---------------------------------------------------------------------------

export async function criarRecorrencia(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const natureza = texto(dados, "natureza") as "despesa" | "receita";
    const dia = Number(texto(dados, "dia_do_mes"));
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new ErroValidacao("Dia do mês deve ser de 1 a 31.");
    const inicio = mesCampo(dados, "inicio_mes");
    const { data: rec, error } = await db
      .from("recorrencias")
      .insert({
        descricao: texto(dados, "descricao"),
        natureza,
        categoria_id: texto(dados, "categoria_id"),
        conta_id: texto(dados, "conta_id"),
        dia_do_mes: dia,
        inicio_mes: inicio,
      })
      .select("id")
      .single();
    checar(error);
    checar(
      (await db.from("recorrencia_valores").insert({
        recorrencia_id: rec!.id,
        a_partir_de: inicio,
        valor_centavos: reais(dados, "valor"),
      })).error,
    );
    await sincronizarRecorrencias(db, rec!.id);
  });
}

/** Q34: mudança de valor a partir de um mês, sem alterar o passado. */
export async function novaVigencia(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const id = texto(dados, "recorrencia_id");
    checar(
      (await db.from("recorrencia_valores").upsert(
        { recorrencia_id: id, a_partir_de: mesCampo(dados, "a_partir_de"), valor_centavos: reais(dados, "valor") },
        { onConflict: "recorrencia_id,a_partir_de" },
      )).error,
    );
    await sincronizarRecorrencias(db, id);
  });
}

export async function encerrarRecorrencia(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const id = texto(dados, "recorrencia_id");
    checar((await db.from("recorrencias").update({ fim_mes: mesCampo(dados, "fim_mes") }).eq("id", id)).error);
    await sincronizarRecorrencias(db, id);
  });
}

// ---------------------------------------------------------------------------
// Orçamento
// ---------------------------------------------------------------------------

export async function definirOrcamento(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    checar(
      (await db.from("orcamentos").upsert(
        {
          categoria_id: texto(dados, "categoria_id"),
          a_partir_de: mesCampo(dados, "a_partir_de"),
          // vazio = sem orçamento a partir desse mês
          valor_centavos: String(dados.get("valor") ?? "").trim() ? reais(dados, "valor", { positivo: false }) : 0,
        },
        { onConflict: "categoria_id,a_partir_de" },
      )).error,
    );
  });
}

// ---------------------------------------------------------------------------
// Itens do orçamento (categorias de primeiro nível)
// ---------------------------------------------------------------------------

type TipoItem = "despesa" | "investimento" | "receita";

function tipoItem<T extends TipoItem>(dados: FormData, permitidos: readonly T[]): T {
  const t = texto(dados, "tipo") as T;
  if (!permitidos.includes(t)) throw new ErroValidacao("Tipo inválido.");
  return t;
}

async function categoriaEditavel(db: Awaited<ReturnType<typeof supabaseServidor>>, id: string) {
  const { data, error } = await db.from("categorias").select("*").eq("id", id).single();
  checar(error);
  if (data!.sistema) throw new ErroValidacao(`"${data!.nome}" é usada pela importação e não pode ser alterada.`);
  return data!;
}

export async function criarCategoria(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const nome = texto(dados, "nome");
    const tipo = tipoItem(dados, ["despesa", "investimento", "receita"] as const);
    const { data: existente } = await db.from("categorias").select("id, ativa").is("pai_id", null).eq("nome", nome).maybeSingle();
    let id: string;
    if (existente) {
      if (existente.ativa) throw new ErroValidacao(`Já existe um item chamado "${nome}".`);
      // foi removido antes: volta a valer, com o histórico
      checar((await db.from("categorias").update({ ativa: true, tipo }).eq("id", existente.id)).error);
      checar((await db.from("categorias").update({ ativa: true }).eq("pai_id", existente.id)).error);
      id = existente.id;
    } else {
      const { data: ultima } = await db.from("categorias").select("ordem").order("ordem", { ascending: false }).limit(1).maybeSingle();
      const { data: nova, error } = await db
        .from("categorias")
        .insert({ nome, tipo, ordem: (ultima?.ordem ?? 0) + 1 })
        .select("id")
        .single();
      checar(error);
      id = nova!.id;
    }
    // receita não tem orçamento (orçamento é limite de gasto)
    if (tipo !== "receita" && String(dados.get("valor") ?? "").trim()) {
      checar(
        (await db.from("orcamentos").upsert(
          { categoria_id: id, a_partir_de: mesCampo(dados, "a_partir_de"), valor_centavos: reais(dados, "valor", { positivo: false }) },
          { onConflict: "categoria_id,a_partir_de" },
        )).error,
      );
    }
  });
}

export async function editarCategoria(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const cat = await categoriaEditavel(db, texto(dados, "categoria_id"));
    const nome = texto(dados, "nome");
    // receita continua receita; despesa e investimento podem trocar entre si
    const tipo = cat.tipo === "receita" ? "receita" : tipoItem(dados, ["despesa", "investimento"] as const);
    const { error } = await db.from("categorias").update({ nome, tipo }).eq("id", cat.id);
    if (error?.code === "23505") throw new ErroValidacao(`Já existe um item chamado "${nome}".`);
    checar(error);
  });
}

/**
 * Remove o item do orçamento. Se já tem lançamentos, fixos ou regras ligados a
 * ele (ou às subcategorias), só some das listas: o histórico continua certo.
 */
export async function removerCategoria(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const cat = await categoriaEditavel(db, texto(dados, "categoria_id"));
    const { data: filhas } = await db.from("categorias").select("id").eq("pai_id", cat.id);
    const ids = [cat.id, ...(filhas ?? []).map((f) => f.id)];
    const usos = await Promise.all([
      ...(["lancamentos", "recorrencias", "parcelamentos", "importacao_itens"] as const).map((t) =>
        db.from(t).select("categoria_id", { count: "exact", head: true }).in("categoria_id", ids),
      ),
      db.from("importacao_itens").select("id", { count: "exact", head: true }).in("categoria_sugerida_id", ids),
    ]);
    const emUso = usos.some((u) => (u.count ?? 0) > 0);
    checar((await db.from("orcamentos").delete().eq("categoria_id", cat.id)).error);
    if (emUso) {
      checar((await db.from("categorias").update({ ativa: false }).in("id", ids)).error);
    } else {
      checar((await db.from("regras_categorizacao").delete().in("categoria_id", ids)).error);
      if (filhas?.length) checar((await db.from("categorias").delete().eq("pai_id", cat.id)).error);
      checar((await db.from("categorias").delete().eq("id", cat.id)).error);
    }
  });
}

/** Q42: forma de pagamento habitual da categoria (conta corrente ou cartão). */
export async function definirContaHabitual(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const conta = String(dados.get("conta_habitual_id") ?? "");
    checar(
      (await db
        .from("categorias")
        .update({ conta_habitual_id: conta || null })
        .eq("id", texto(dados, "categoria_id"))).error,
    );
  });
}

// ---------------------------------------------------------------------------
// Cartões e faturas
// ---------------------------------------------------------------------------

function dia(dados: FormData, campo: string): number {
  const n = Number(texto(dados, campo));
  if (!Number.isInteger(n) || n < 1 || n > 31) throw new ErroValidacao("Dia deve ser de 1 a 31.");
  return n;
}

export async function criarCartao(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const { error } = await db.from("contas").insert({
      nome: texto(dados, "nome"),
      tipo: "cartao",
      instituicao: texto(dados, "instituicao", false) || null,
      dia_fechamento: dia(dados, "dia_fechamento"),
      dia_vencimento: dia(dados, "dia_vencimento"),
      conta_pagamento_id: texto(dados, "conta_pagamento_id", false) || null,
    });
    if (error?.code === "23505") throw new ErroValidacao("Já existe uma conta com esse nome.");
    checar(error);
  });
}

/** Pagamento de fatura: transferência da conta para o cartão (Q10). Aceita parcial. */
export async function pagarFatura(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const faturaId = texto(dados, "fatura_id");
    const { data: fatura, error } = await db.from("faturas").select("cartao_id").eq("id", faturaId).single();
    checar(error);
    const valor = reais(dados, "valor");
    const transferencia_id = crypto.randomUUID();
    const comum = {
      data: dataCampo(dados, "data"),
      natureza: "transferencia" as const,
      transferencia_id,
      descricao: "Pagamento de fatura",
    };
    checar(
      (await db.from("lancamentos").insert([
        { ...comum, conta_id: texto(dados, "conta_id"), valor_centavos: -valor },
        { ...comum, conta_id: fatura!.cartao_id, valor_centavos: valor, fatura_id: faturaId },
      ])).error,
    );
  });
}

/** O banco às vezes desloca fechamento/vencimento: ajusta as datas de uma fatura. */
export async function ajustarDatasFatura(_: EstadoAcao, dados: FormData) {
  return executar(async () => {
    const db = await supabaseServidor();
    const fechamento = dataCampo(dados, "data_fechamento");
    const vencimento = dataCampo(dados, "data_vencimento");
    if (fechamento > vencimento) throw new ErroValidacao("O fechamento não pode ser depois do vencimento.");
    const { data: f, error } = await db
      .from("faturas")
      .update({ data_fechamento: fechamento, data_vencimento: vencimento })
      .eq("id", texto(dados, "fatura_id"))
      .select("cartao_id")
      .single();
    checar(error);
    await realocarComprasDoCartao(db, f!.cartao_id);
  });
}
