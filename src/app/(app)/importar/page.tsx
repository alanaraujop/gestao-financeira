import { Suspense } from "react";
import Link from "next/link";
import { carregarContas, hoje as lerHoje } from "@/lib/dados";
import { llmDisponivel } from "@/lib/categorizador";
import { supabaseServidor } from "@/lib/supabase/server";
import { mesDe, somarMeses } from "@/dominio/datas";
import { Formulario } from "@/components/formulario";
import { CabecalhoPagina, Botao, Campo, Cartao, Carregando, Selecao, Vazio } from "@/components/ui";
import { enviarArquivo } from "./acoes";

export default function Importar() {
  return (
    <>
      <CabecalhoPagina sobretitulo="Dia a dia" titulo="Importar" descricao="Extratos e faturas em OFX ou CSV, revisados antes de entrar." />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </>
  );
}

const STATUS: Record<string, string> = { revisao: "aguardando revisão", concluida: "concluída", descartada: "descartada" };

async function Conteudo() {
  const db = await supabaseServidor();
  const [contas, hoje, { data: importacoes }] = await Promise.all([
    carregarContas(db),
    lerHoje(),
    db.from("importacoes").select("id, arquivo_nome, status, criado_em, contas(nome)").order("criado_em", { ascending: false }).limit(20),
  ]);
  const elegiveis = contas.filter((c) => c.tipo !== "investimento");

  return (
    <div className="grid gap-4 md:grid-cols-[22rem_1fr]">
      <Cartao titulo="Importar extrato ou fatura">
        {elegiveis.length === 0 ? (
          <Vazio>Cadastre uma conta ou cartão primeiro.</Vazio>
        ) : (
          <Formulario acao={enviarArquivo} limparAoSalvar={false} className="flex flex-col gap-3">
            <Selecao rotulo="De qual conta ou cartão é o arquivo?" name="conta_id" required>
              {elegiveis.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}{c.tipo === "cartao" ? " (cartão)" : ""}</option>
              ))}
            </Selecao>
            <Campo
              rotulo="Se for fatura de cartão: mês do vencimento"
              name="mes_fatura"
              type="month"
              defaultValue={somarMeses(mesDe(hoje), 1)}
            />
            <Campo rotulo="Arquivo (OFX ou CSV)" name="arquivo" type="file" accept=".ofx,.csv,.txt" required />
            <Botao type="submit" className="w-full">Ler arquivo</Botao>
            <p className="text-xs text-muted-foreground">
              Nada é gravado antes da revisão. {llmDisponivel()
                ? "As categorias novas são sugeridas pela IA (vão só descrição, valor e data)."
                : "IA desligada (sem ANTHROPIC_API_KEY): só as categorias já aprendidas são sugeridas."}
            </p>
          </Formulario>
        )}
      </Cartao>

      <Cartao titulo="Importações recentes">
        {!importacoes?.length ? (
          <Vazio>Nenhuma importação ainda.</Vazio>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {importacoes.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate">{i.arquivo_nome}</span>
                  <span className="text-xs text-muted-foreground">{i.contas?.nome} · {new Date(i.criado_em).toLocaleDateString("pt-BR")}</span>
                </span>
                {i.status === "revisao" ? (
                  <Link href={`/importar/${i.id}`} className="text-destaque">Revisar</Link>
                ) : (
                  <span className="text-xs text-muted-foreground">{STATUS[i.status]}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
}
