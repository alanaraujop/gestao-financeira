import "server-only";
import { createHash } from "node:crypto";
import { somarMesesData, somarMeses, mesDe } from "@/dominio/datas";
import { lerCsv, normalizarSinal } from "@/dominio/importacao/csv";
import { acharDuplicatas } from "@/dominio/importacao/duplicatas";
import { detectarParcela, normalizarEstabelecimento, pareceTipo } from "@/dominio/importacao/normalizar";
import { lerOfx } from "@/dominio/importacao/ofx";
import type { ItemLido } from "@/dominio/importacao/tipos";
import { sugerirCategorias, type TipoItem } from "@/lib/categorizador";
import {
  type Cliente,
  carregarCategorias,
  criarParcelamento,
  faturaPagaEm,
  garantirFaturaDoMes,
  todasAsLinhas,
} from "@/lib/dados";

export class ErroImportacao extends Error {}

function falhou(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Extratos de banco brasileiro muitas vezes vêm em Windows-1252. */
export function decodificar(bytes: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}

/** Sem identificador do banco, um hash da linha impede importar o mesmo arquivo duas vezes. */
function idsEstaveis(itens: ItemLido[]): ItemLido[] {
  const vistos = new Map<string, number>();
  return itens.map((i) => {
    if (i.idExterno) return i;
    const base = `${i.data}|${i.valor}|${i.descricao.trim().toLowerCase()}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { ...i, idExterno: "h:" + createHash("sha1").update(`${base}|${n}`).digest("hex").slice(0, 20) };
  });
}

/**
 * Lê o arquivo, sugere categorias (regras aprendidas, depois IA), aponta
 * duplicatas e parcelas, e grava tudo como itens para revisão.
 */
export async function prepararImportacao(
  db: Cliente,
  p: { contaId: string; arquivoNome: string; conteudo: string; mesFatura: string | null },
): Promise<string> {
  const { data: conta, error } = await db.from("contas").select("*").eq("id", p.contaId).single();
  falhou(error);
  if (conta!.tipo === "investimento") throw new ErroImportacao("Importe extratos de conta corrente ou faturas de cartão.");
  const ehCartao = conta!.tipo === "cartao";
  if (ehCartao && !p.mesFatura) throw new ErroImportacao("Informe o mês de vencimento da fatura.");

  const ehOfx = /<OFX>/i.test(p.conteudo) || p.arquivoNome.toLowerCase().endsWith(".ofx");
  let lido;
  try {
    lido = ehOfx ? lerOfx(p.conteudo) : lerCsv(p.conteudo);
  } catch (e) {
    throw new ErroImportacao(e instanceof Error ? e.message : "Não consegui ler o arquivo.");
  }
  if (lido.tipoConta !== "desconhecido" && lido.tipoConta !== conta!.tipo) {
    throw new ErroImportacao(
      lido.tipoConta === "cartao"
        ? "Este arquivo parece ser de cartão de crédito, mas a conta escolhida é corrente."
        : "Este arquivo parece ser extrato de conta, mas a conta escolhida é um cartão.",
    );
  }
  const itens = idsEstaveis(normalizarSinal(lido.itens, ehCartao ? "cartao" : "corrente"));
  if (!itens.length) throw new ErroImportacao("O arquivo não tem lançamentos.");

  // --- já importados antes (mesmo identificador) ficam de fora ---
  const { data: jaImportados } = await db
    .from("lancamentos")
    .select("id_externo")
    .eq("conta_id", p.contaId)
    .in("id_externo", itens.map((i) => i.idExterno!));
  // itens que a pessoa já mandou ignorar numa importação concluída também contam como vistos
  const { data: jaIgnorados } = await db
    .from("importacao_itens")
    .select("id_externo, importacoes!inner(conta_id, status)")
    .eq("importacoes.conta_id", p.contaId)
    .eq("importacoes.status", "concluida")
    .eq("decisao", "ignorar")
    .in("id_externo", itens.map((i) => i.idExterno!));
  const repetidos = new Set([...(jaImportados ?? []), ...(jaIgnorados ?? [])].map((x) => x.id_externo));
  const novos = itens.filter((i) => !repetidos.has(i.idExterno));
  if (!novos.length) throw new ErroImportacao("Todos os lançamentos deste arquivo já foram importados.");

  // --- duplicatas com lançamentos digitados à mão ---
  const datas = novos.map((i) => i.data).sort();
  const existentes = await todasAsLinhas((de, ate) =>
    db
      .from("lancamentos")
      .select("id, data, valor_centavos, id_externo, status, recorrencia_id")
      .eq("conta_id", p.contaId)
      .neq("natureza", "transferencia")
      .gte("data", somarMesesData(datas[0], -1))
      .lte("data", somarMesesData(datas.at(-1)!, 1))
      .order("id")
      .range(de, ate),
  );
  const duplicatas = acharDuplicatas(
    novos.map((i) => ({ data: i.data, valor: i.valor, idExterno: null })),
    // só os digitados à mão: o que já veio de arquivo não é duplicata de outro arquivo
    existentes
      .filter((e) => !e.id_externo)
      .map((e) => ({
        id: e.id,
        data: e.data,
        valor: e.valor_centavos,
        idExterno: null,
        previsto: e.status === "previsto" && e.recorrencia_id !== null,
      })),
  );

  // --- parcelas: já existe parcelamento cadastrado desta compra? ---
  const { data: parcelamentos } = ehCartao
    ? await db.from("parcelamentos").select("id, descricao, total_parcelas, valor_total_centavos, lancamentos(id, parcela_numero, valor_centavos)").eq("cartao_id", p.contaId)
    : { data: [] };

  const enriquecidos = novos.map((i, n) => {
    const estabelecimento = normalizarEstabelecimento(i.descricao);
    const parcela = ehCartao ? detectarParcela(i.descricao) : null;
    let parcelamentoExistente: string | null = null;
    let duplicata = duplicatas[n];
    if (parcela) {
      const pm = (parcelamentos ?? []).find(
        (x) =>
          x.total_parcelas === parcela.total &&
          normalizarEstabelecimento(x.descricao) === estabelecimento &&
          x.lancamentos.some((l) => Math.abs(l.valor_centavos - i.valor) <= 1),
      );
      if (pm) {
        parcelamentoExistente = pm.id;
        duplicata = pm.lancamentos.find((l) => l.parcela_numero === parcela.numero)?.id ?? duplicata;
      }
    }
    return { ...i, estabelecimento, parcela, parcelamentoExistente, duplicata };
  });

  // --- sugestões: regras aprendidas primeiro, IA para o resto ---
  const unicos = [...new Set(enriquecidos.map((i) => i.estabelecimento))];
  const { data: regras } = await db.from("regras_categorizacao").select("*").in("estabelecimento", unicos);
  const porRegra = new Map((regras ?? []).map((r) => [r.estabelecimento, r.categoria_id]));

  const { todas } = await carregarCategorias(db);
  const nome = new Map(todas.map((c) => [c.id, c]));
  const opcoes = todas
    .filter((c) => !c.sistema || ["IOF", "Anuidade", "Juros e multas", "Estornos"].includes(c.nome))
    .map((c) => ({
      id: c.id,
      caminho: c.pai_id ? `${nome.get(c.pai_id)?.nome} > ${c.nome}` : c.nome,
      tipo: c.tipo,
    }));

  const paraIa = new Map<string, (typeof enriquecidos)[number]>();
  for (const i of enriquecidos) {
    if (!porRegra.has(i.estabelecimento) && !paraIa.has(i.estabelecimento)) paraIa.set(i.estabelecimento, i);
  }
  const { sugestoes, aviso } = await sugerirCategorias(
    [...paraIa.values()].map((i, k) => ({ chave: `i${k}`, descricao: i.descricao, valor: i.valor, data: i.data })),
    opcoes,
    ehCartao ? "cartao" : "corrente",
  );
  const sugestaoPorEstab = new Map([...paraIa.keys()].map((estab, k) => [estab, sugestoes.get(`i${k}`)]));

  // --- grava a importação e os itens ---
  const faturaId = ehCartao ? await garantirFaturaDoMes(db, p.contaId, p.mesFatura!) : null;
  // Q32: total da fatura no arquivo (sem os pagamentos), para conferir com o calculado
  const totalArquivo = ehCartao ? -itens.filter((i) => !pareceTipo(i.descricao)).reduce((s, i) => s + i.valor, 0) : null;
  const { data: imp, error: e2 } = await db
    .from("importacoes")
    .insert({
      conta_id: p.contaId,
      instituicao: conta!.instituicao ?? "outra",
      formato: lido.formato,
      arquivo_nome: p.arquivoNome,
      fatura_id: faturaId,
      total_arquivo_centavos: totalArquivo,
      usou_llm: sugestoes.size > 0,
      aviso: [
        repetidos.size ? `${repetidos.size} lançamento(s) já importados antes foram ignorados.` : null,
        aviso,
      ].filter(Boolean).join(" ") || null,
    })
    .select("id")
    .single();
  falhou(e2);

  const linhas = enriquecidos.map((i, ordem) => {
    const regra = porRegra.get(i.estabelecimento);
    const ia = regra ? undefined : sugestaoPorEstab.get(i.estabelecimento);
    const heuristica = pareceTipo(i.descricao);
    let tipo: TipoItem = heuristica ?? ia?.tipo ?? (i.valor > 0 && !ehCartao ? "receita" : "gasto");
    if (ehCartao && tipo !== "pagamento_fatura") tipo = "gasto"; // na fatura, só gasto ou pagamento
    const categoria = regra ?? ia?.categoriaId ?? null;
    const ehPagamentoNoCartao = ehCartao && tipo === "pagamento_fatura";
    return {
      importacao_id: imp!.id,
      ordem,
      data: i.data,
      valor_centavos: i.valor,
      descricao_original: i.descricao,
      id_externo: i.idExterno,
      estabelecimento: i.estabelecimento,
      categoria_sugerida_id: categoria,
      categoria_id: categoria,
      origem_sugestao: regra ? "regra" : ia ? "llm" : null,
      confianca: regra ? 1 : ia?.confianca ?? null,
      duplicata_de_id: i.duplicata,
      parcela_numero: i.parcela?.numero ?? null,
      parcela_total: i.parcela?.total ?? null,
      parcelamento_existente_id: i.parcelamentoExistente,
      tipo_sugerido: tipo,
      tipo,
      // pagamento que aparece na fatura é registrado pelo extrato da conta
      decisao: i.duplicata ? "mesclar" : ehPagamentoNoCartao ? "ignorar" : "importar",
    };
  });
  falhou((await db.from("importacao_itens").insert(linhas)).error);
  return imp!.id;
}

export interface DecisaoItem {
  decisao: "importar" | "ignorar" | "mesclar";
  categoriaId: string | null;
  tipo: TipoItem;
  destinoId: string | null;
}

/** Fatura que um pagamento quita: a de vencimento mais próximo da data do pagamento. */
/** Grava as decisões da revisão e ensina as categorias escolhidas. */
export async function concluirImportacao(db: Cliente, importacaoId: string, decisoes: Map<string, DecisaoItem>) {
  const { data: imp, error } = await db
    .from("importacoes")
    .select("*, contas(tipo), faturas(id, data_fechamento)")
    .eq("id", importacaoId)
    .single();
  falhou(error);
  if (imp!.status !== "revisao") throw new ErroImportacao("Esta importação já foi concluída.");
  const ehCartao = imp!.contas?.tipo === "cartao";
  const { data: itens, error: e2 } = await db.from("importacao_itens").select("*").eq("importacao_id", importacaoId).order("ordem");
  falhou(e2);
  const { data: catInvest } = await db.from("categorias").select("id").eq("tipo", "investimento").is("pai_id", null).limit(1).single();

  const aprendidas = new Map<string, string>();
  for (const item of itens!) {
    const d = decisoes.get(item.id);
    if (!d) continue;
    const origem = {
      importacao_id: importacaoId,
      id_externo: item.id_externo,
      descricao_original: item.descricao_original,
      estabelecimento: item.estabelecimento,
    };
    await db.from("importacao_itens").update({ decisao: d.decisao, categoria_id: d.categoriaId, tipo: d.tipo, destino_conta_id: d.destinoId }).eq("id", item.id);
    if (d.decisao === "ignorar") continue;
    if (d.categoriaId && item.estabelecimento && d.tipo !== "pagamento_fatura") aprendidas.set(item.estabelecimento, d.categoriaId);

    if (d.decisao === "mesclar" && item.duplicata_de_id) {
      // o lançamento digitado à mão (ou previsto do fixo) vira o importado:
      // ganha o identificador, a data e o valor do banco
      const { data: atual } = await db.from("lancamentos").select("valor_centavos, data").eq("id", item.duplicata_de_id).single();
      const mudou = atual && (atual.valor_centavos !== item.valor_centavos || atual.data !== item.data);
      const { error: e } = await db
        .from("lancamentos")
        .update({
          ...origem,
          status: "confirmado",
          valor_centavos: item.valor_centavos,
          data: item.data,
          ...(mudou ? { editado_manualmente: true } : {}),
          ...(d.categoriaId ? { categoria_id: d.categoriaId } : {}),
        })
        .eq("id", item.duplicata_de_id);
      falhou(e);
      await db.from("importacao_itens").update({ lancamento_id: item.duplicata_de_id }).eq("id", item.id);
      continue;
    }

    let lancamentoId: string | null = null;
    if (d.tipo === "pagamento_fatura" || d.tipo === "aporte" || d.tipo === "resgate") {
      if (ehCartao) continue; // pagamentos são registrados pelo lado da conta
      if (!d.destinoId) throw new ErroImportacao(`Escolha o destino de "${item.descricao_original}".`);
      const transferencia_id = crypto.randomUUID();
      const comum = { data: item.data, natureza: "transferencia" as const, transferencia_id, descricao: item.descricao_original };
      const valor = Math.abs(item.valor_centavos);
      const saida = d.tipo !== "resgate";
      const pernaDestino =
        d.tipo === "pagamento_fatura"
          ? { conta_id: d.destinoId, valor_centavos: valor, fatura_id: await faturaPagaEm(db, d.destinoId, item.data) }
          : { conta_id: d.destinoId, valor_centavos: saida ? valor : -valor, categoria_id: d.tipo === "aporte" ? catInvest?.id ?? null : null };
      const { data: criadas, error: e } = await db
        .from("lancamentos")
        .insert([
          { ...comum, ...origem, conta_id: imp!.conta_id, valor_centavos: saida ? -valor : valor, categoria_id: d.tipo === "aporte" ? catInvest?.id ?? null : null },
          { ...comum, ...pernaDestino },
        ])
        .select("id");
      falhou(e);
      lancamentoId = criadas![0].id;
    } else if (ehCartao && item.parcela_numero && item.parcela_total && !item.parcelamento_existente_id) {
      // parcela k/N nova: cria o parcelamento com as parcelas k..N
      const k = item.parcela_numero;
      const fechamento = imp!.faturas!.data_fechamento;
      // data no arquivo pode ser a da compra original ou a da parcela
      const dataEhOriginal = mesDe(item.data) < somarMeses(mesDe(fechamento), -1);
      const dataCompra = dataEhOriginal ? item.data : somarMesesData(item.data, -(k - 1));
      const valorParcela = Math.abs(item.valor_centavos);
      const descricao = item.descricao_original.replace(/\s*-?\s*(parcela|parc\.?)\s*\d{1,2}\s*(\/|de)\s*\d{1,2}.*$/i, "").replace(/\s+\d{1,2}\/\d{1,2}\s*$/, "").trim() || item.descricao_original;
      await criarParcelamento(db, {
        cartaoId: imp!.conta_id,
        descricao,
        categoriaId: d.categoriaId,
        dataCompra,
        valorTotal: valorParcela * item.parcela_total,
        parcelas: item.parcela_total,
        aPartirDe: k,
        faturaDaPrimeira: imp!.fatura_id!,
        importacao: { importacaoId, idExterno: item.id_externo, descricaoOriginal: item.descricao_original, estabelecimento: item.estabelecimento ?? "" },
      });
    } else {
      const natureza = d.tipo === "receita" ? "receita" : "despesa";
      const { data: criado, error: e } = await db
        .from("lancamentos")
        .insert({
          ...origem,
          conta_id: imp!.conta_id,
          data: item.data,
          valor_centavos: item.valor_centavos,
          natureza,
          status: "confirmado",
          categoria_id: d.categoriaId,
          descricao: item.descricao_original,
          fatura_id: ehCartao ? imp!.fatura_id : null,
        })
        .select("id")
        .single();
      falhou(e);
      lancamentoId = criado!.id;
    }
    if (lancamentoId) await db.from("importacao_itens").update({ lancamento_id: lancamentoId }).eq("id", item.id);
  }

  for (const [estabelecimento, categoria_id] of aprendidas) {
    const { data: atual } = await db.from("regras_categorizacao").select("usos").eq("estabelecimento", estabelecimento).maybeSingle();
    falhou(
      (await db.from("regras_categorizacao").upsert({
        estabelecimento,
        categoria_id,
        usos: (atual?.usos ?? 0) + 1,
        atualizado_em: new Date().toISOString(),
      })).error,
    );
  }

  if (ehCartao && imp!.fatura_id && imp!.total_arquivo_centavos !== null) {
    falhou((await db.from("faturas").update({ total_arquivo_centavos: imp!.total_arquivo_centavos }).eq("id", imp!.fatura_id)).error);
  }
  falhou((await db.from("importacoes").update({ status: "concluida" }).eq("id", importacaoId)).error);
}
