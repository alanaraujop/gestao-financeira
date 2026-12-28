import { Suspense } from "react";
import { carregarCategorias, carregarContas, hoje as lerHoje } from "@/lib/dados";
import { formatarReais, nomeMes } from "@/lib/dinheiro";
import { supabaseServidor } from "@/lib/supabase/server";
import { mesDe } from "@/dominio/datas";
import { valorVigente } from "@/dominio/recorrencias";
import { Formulario } from "@/components/formulario";
import { OpcoesCategoria } from "@/components/opcoes-categoria";
import { CabecalhoPagina, Botao, Campo, Cartao, Carregando, Selecao, Valor, Vazio, estiloAba } from "@/components/ui";
import { criarRecorrencia, encerrarRecorrencia, novaVigencia } from "../acoes";

export default function Fixos({ searchParams }: PageProps<"/fixos">) {
  return (
    <>
      <CabecalhoPagina sobretitulo="Planejamento" titulo="Fixos e receitas" descricao="Contas e receitas que se repetem todo mês." />
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/fixos">["searchParams"] }) {
  const sp = await searchParams;
  const natureza = sp.tipo === "receita" ? "receita" : "despesa";
  const mesAtual = mesDe(await lerHoje());
  const db = await supabaseServidor();
  const [contas, { todas }, { data: recs, error }] = await Promise.all([
    carregarContas(db),
    carregarCategorias(db),
    db.from("recorrencias").select("*, recorrencia_valores(*), categorias(nome), contas(nome)").order("descricao"),
  ]);
  if (error) throw new Error(error.message);
  const correntes = contas.filter((c) => c.tipo === "corrente");

  const grupos = [
    { titulo: "Receitas recorrentes", lista: recs!.filter((r) => r.natureza === "receita") },
    { titulo: "Gastos fixos", lista: recs!.filter((r) => r.natureza === "despesa") },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        {grupos.map((g) => (
          <Cartao key={g.titulo} titulo={g.titulo}>
            {g.lista.length === 0 ? (
              <Vazio>Nada cadastrado.</Vazio>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {g.lista.map((r) => {
                  const vig = r.recorrencia_valores.map((v) => ({ aPartirDe: v.a_partir_de.slice(0, 7), valor: v.valor_centavos }));
                  const encerrado = r.fim_mes && r.fim_mes.slice(0, 7) < mesAtual;
                  const valor = valorVigente(vig, mesAtual) ?? vig[0]?.valor ?? 0;
                  return (
                    <li key={r.id} className={`py-3 text-sm ${encerrado ? "opacity-50" : ""}`}>
                      <div className="flex justify-between gap-2">
                        <span>
                          <span className="font-medium">{r.descricao}</span>
                          <span className="block text-xs text-muted-foreground">
                            {r.categorias?.nome} · {r.contas?.nome} · todo dia {r.dia_do_mes}
                            {r.fim_mes && ` · até ${nomeMes(r.fim_mes.slice(0, 7))}`}
                          </span>
                        </span>
                        <Valor centavos={valor} />
                      </div>
                      {vig.length > 1 && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Histórico: {vig.sort((a, b) => a.aPartirDe.localeCompare(b.aPartirDe)).map((v) => `${nomeMes(v.aPartirDe)} ${formatarReais(v.valor)}`).join(" → ")}
                        </p>
                      )}
                      {!encerrado && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs text-destaque">Mudar valor ou encerrar</summary>
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            <Formulario acao={novaVigencia} className="flex items-end gap-2">
                              <input type="hidden" name="recorrencia_id" value={r.id} />
                              <Campo rotulo="Novo valor a partir de" name="a_partir_de" type="month" defaultValue={mesAtual} required />
                              <Campo rotulo="Valor" name="valor" inputMode="decimal" required className="w-24" />
                              <Botao variante="secundario" type="submit">Salvar</Botao>
                            </Formulario>
                            <Formulario acao={encerrarRecorrencia} className="flex items-end gap-2">
                              <input type="hidden" name="recorrencia_id" value={r.id} />
                              <Campo rotulo="Último mês" name="fim_mes" type="month" defaultValue={mesAtual} required />
                              <Botao variante="secundario" type="submit">Encerrar</Botao>
                            </Formulario>
                          </div>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>
        ))}
      </div>

      <Cartao titulo="Novo fixo ou receita">
        <div className="mb-4 flex gap-1 rounded-xl border border-border-subtle bg-campo p-1">
          {(["despesa", "receita"] as const).map((t) => (
            <a
              key={t}
              href={`?tipo=${t}`}
              className={estiloAba(natureza === t)}
            >
              {t === "despesa" ? "Gasto fixo" : "Receita"}
            </a>
          ))}
        </div>
        {correntes.length === 0 ? (
          <Vazio>Cadastre uma conta corrente primeiro.</Vazio>
        ) : (
          <Formulario acao={criarRecorrencia} className="flex flex-col gap-3">
            <input type="hidden" name="natureza" value={natureza} />
            <Campo rotulo="Descrição" name="descricao" placeholder={natureza === "despesa" ? "Aluguel" : "Salário"} required />
            <Campo rotulo="Valor mensal (R$)" name="valor" inputMode="decimal" required />
            <Selecao rotulo="Categoria" name="categoria_id" required>
              <OpcoesCategoria categorias={todas} tipo={natureza} />
            </Selecao>
            <Selecao rotulo="Pago em" name="conta_id">
              {contas.filter((c) => c.tipo === "corrente" || (natureza === "despesa" && c.tipo === "cartao")).map((c) => (
                <option key={c.id} value={c.id}>{c.nome}{c.tipo === "cartao" ? " (cartão)" : ""}</option>
              ))}
            </Selecao>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Dia do mês" name="dia_do_mes" type="number" min={1} max={31} defaultValue={5} required />
              <Campo rotulo="A partir de" name="inicio_mes" type="month" defaultValue={mesAtual} required />
            </div>
            <Botao type="submit" className="w-full">Salvar</Botao>
            <p className="text-xs text-muted-foreground">Gera lançamentos previstos para os próximos 12 meses. Confirme cada um em Lançamentos quando acontecer.</p>
          </Formulario>
        )}
      </Cartao>
    </div>
  );
}
