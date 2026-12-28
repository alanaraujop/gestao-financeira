import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// Q29: o LLM só sugere; a pessoa revisa antes de gravar. Vai para a API apenas
// descrição, valor e data de cada lançamento — nada de conta, titular ou cartão.

export type TipoItem = "gasto" | "receita" | "pagamento_fatura" | "aporte" | "resgate";

export interface ItemParaCategorizar {
  chave: string; // identifica o item na resposta
  descricao: string;
  valor: number; // centavos, negativo = saída
  data: string;
}

export interface CategoriaOpcao {
  id: string;
  caminho: string; // "Alimentação fora > Restaurante"
  tipo: "despesa" | "receita" | "investimento";
}

export interface Sugestao {
  categoriaId: string | null;
  tipo: TipoItem;
  confianca: number;
}

const MODELO = "claude-opus-5-6";
const LOTE = 120;

const Resposta = z.object({
  itens: z.array(
    z.object({
      chave: z.string(),
      categoria: z.string().describe("código da categoria, como c12, ou vazio se nenhuma servir"),
      tipo: z.enum(["gasto", "receita", "pagamento_fatura", "aporte", "resgate"]),
      confianca: z.number().describe("de 0 a 1"),
    }),
  ),
});

export function llmDisponivel() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const SISTEMA = `Você categoriza lançamentos financeiros de uma casa no Brasil, vindos de extratos bancários e faturas de cartão.

Para cada lançamento, escolha a categoria mais específica da lista (use o código, como "c12"). Se nenhuma servir com razoável segurança, deixe a categoria vazia em vez de chutar.

Também diga o tipo:
- gasto: compra, conta, tarifa, estorno de compra (valor positivo de uma compra devolvida)
- receita: salário, transferência recebida de outra pessoa, reembolso
- pagamento_fatura: pagamento da fatura de um cartão de crédito
- aporte: dinheiro saindo da conta para uma aplicação ou investimento
- resgate: dinheiro voltando de uma aplicação para a conta

A confiança vai de 0 a 1: use abaixo de 0,6 quando a descrição for genérica (por exemplo "PIX enviado" para um nome de pessoa).
Responda um item para cada chave recebida.`;

/**
 * Sugere categoria e tipo em lotes. Falhas de rede, recusa ou resposta fora do
 * formato não interrompem a importação: os itens ficam sem sugestão.
 */
export async function sugerirCategorias(
  itens: ItemParaCategorizar[],
  categorias: CategoriaOpcao[],
  contexto: "corrente" | "cartao",
): Promise<{ sugestoes: Map<string, Sugestao>; aviso: string | null }> {
  const sugestoes = new Map<string, Sugestao>();
  if (!itens.length) return { sugestoes, aviso: null };
  if (!llmDisponivel()) {
    return { sugestoes, aviso: "Sem ANTHROPIC_API_KEY: só as categorias já aprendidas foram sugeridas." };
  }

  const client = new Anthropic();
  const codigo = new Map(categorias.map((c, i) => [`c${i + 1}`, c]));
  const listaCategorias = [...codigo].map(([k, c]) => `${k}: ${c.caminho} (${c.tipo})`).join("\n");
  let falhas = 0;

  for (let i = 0; i < itens.length; i += LOTE) {
    const lote = itens.slice(i, i + LOTE);
    const linhas = lote
      .map((it) => `${it.chave} | ${it.data} | ${(it.valor / 100).toFixed(2)} | ${it.descricao}`)
      .join("\n");
    try {
      const resposta = await client.beta.messages.parse({
        model: MODELO,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(Resposta) },
        system: [{ type: "text", text: `${SISTEMA}\n\nCategorias:\n${listaCategorias}`, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: `Origem: ${contexto === "cartao" ? "fatura de cartão de crédito" : "extrato de conta corrente"}.
Valores negativos são saídas. Lançamentos (chave | data | valor em R$ | descrição):
${linhas}`,
          },
        ],
      });
      if (resposta.stop_reason !== "end_turn" || !resposta.parsed_output) {
        falhas++;
        continue;
      }
      for (const s of resposta.parsed_output.itens) {
        const cat = codigo.get(s.categoria.trim());
        sugestoes.set(s.chave, {
          categoriaId: cat?.id ?? null,
          tipo: s.tipo,
          confianca: Math.max(0, Math.min(1, s.confianca)),
        });
      }
    } catch (e) {
      falhas++;
      if (e instanceof Anthropic.AuthenticationError) {
        return { sugestoes, aviso: "A chave da API da Anthropic foi recusada: confira ANTHROPIC_API_KEY." };
      }
      console.error("Falha ao sugerir categorias:", e);
    }
  }
  return {
    sugestoes,
    aviso: falhas ? "Parte dos lançamentos ficou sem sugestão da IA; categorize-os na revisão." : null,
  };
}
