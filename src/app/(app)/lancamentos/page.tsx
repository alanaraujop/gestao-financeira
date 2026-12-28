import { Suspense } from "react";
import Link from "next/link";
import { carregarCategorias, carregarContas, hoje as lerHoje } from "@/lib/dados";
import { formatarData, nomeMes } from "@/lib/dinheiro";
import { supabaseServidor } from "@/lib/supabase/server";
import { mesDe, somarMeses, diasNoMes } from "@/dominio/datas";
import { Formulario } from "@/components/formulario";
import { OpcoesCategoria } from "@/components/opcoes-categoria";
import { CabecalhoPagina, Botao, Campo, Cartao, Carregando, Etiqueta, Selecao, Valor, Vazio, estiloAba } from "@/components/ui";
import { confirmarLancamento, criarLancamento, excluirLancamento } from "../acoes";

export default function Lancamentos({ searchParams }: PageProps<"/lancamentos">) {
  return (
    <>
      <CabecalhoPagina sobretitulo="Dia a dia" titulo="Lançamentos" descricao="Tudo o que entrou e saiu no mês, confirmado ou previsto." />
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/lancamentos">["searchParams"] }) {
  const sp = await searchParams;
  const hoje = await lerHoje();
  const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : mesDe(hoje);
  const natureza = sp.tipo === "receita" ? "receita" : "despesa";

  const db = await supabaseServidor();
  const [contas, { todas }, { data: lancamentos, error }] = await Promise.all([
    carregarContas(db),
    carregarCategorias(db),
    db
      .from("lancamentos")
      .select("id, data, valor_centavos, natureza, status, descricao, recorrencia_id, transferencia_id, parcelamento_id, categorias(nome), contas(nome, tipo)")
      .gte("data", `${mes}-01`)
      .lte("data", `${mes}-${diasNoMes(mes)}`)
      .order("data", { ascending: false })
      .order("criado_em", { ascending: false }),
  ]);
  if (error) throw new Error(error.message);
  const correntes = contas.filter((c) => c.tipo === "corrente");
  const cartoes = contas.filter((c) => c.tipo === "cartao");
  // transferência aparece uma vez só: pela perna da conta corrente
  const visiveis = (lancamentos ?? []).filter((l) => !(l.transferencia_id && l.contas?.tipo !== "corrente"));

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_20rem]">
      <Cartao
        titulo={
          <span className="flex items-center gap-2">
            <Link href={`?mes=${somarMeses(mes, -1)}`} className="rounded px-2 hover:bg-surface-variant" aria-label="Mês anterior">‹</Link>
            {nomeMes(mes)}
            <Link href={`?mes=${somarMeses(mes, 1)}`} className="rounded px-2 hover:bg-surface-variant" aria-label="Próximo mês">›</Link>
          </span>
        }
      >
        {!visiveis.length ? (
          <Vazio>Nenhum lançamento neste mês.</Vazio>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {visiveis.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="num w-11 text-muted-foreground">{formatarData(l.data)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{l.descricao}</span>
                  <span className="block text-xs text-muted-foreground">
                    {l.categorias?.nome ?? (l.natureza === "transferencia" ? "Transferência" : "Sem categoria")} · {l.contas?.nome}
                    {l.status === "previsto" && <Etiqueta tom="alerta" className="ml-1">previsto</Etiqueta>}
                  </span>
                </span>
                <Valor centavos={l.valor_centavos} sinal={l.natureza !== "transferencia"} />
                {l.status === "previsto" ? (
                  <Formulario acao={confirmarLancamento} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={l.id} />
                    <input
                      name="valor"
                      inputMode="decimal"
                      placeholder="valor real"
                      aria-label="Valor real (opcional)"
                      className="w-24 rounded border border-borda-campo px-2 py-1 text-xs"
                    />
                    <Botao variante="link" type="submit">Confirmar</Botao>
                  </Formulario>
                ) : (
                  !l.recorrencia_id && (
                    <form action={excluirLancamento}>
                      <input type="hidden" name="id" value={l.id} />
                      <Botao variante="perigo" type="submit" title={l.parcelamento_id ? "Exclui todas as parcelas" : undefined}>
                        Excluir{l.parcelamento_id ? " compra" : ""}
                      </Botao>
                    </form>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Cartao titulo="Novo lançamento">
        <div className="mb-4 flex gap-1 rounded-xl border border-border-subtle bg-campo p-1">
          {(["despesa", "receita"] as const).map((t) => (
            <Link
              key={t}
              href={`?mes=${mes}&tipo=${t}`}
              className={estiloAba(natureza === t)}
            >
              {t === "despesa" ? "Gasto" : "Receita"}
            </Link>
          ))}
        </div>
        {correntes.length === 0 ? (
          <Vazio>Cadastre uma conta corrente primeiro.</Vazio>
        ) : (
          <Formulario acao={criarLancamento} className="flex flex-col gap-3">
            <input type="hidden" name="natureza" value={natureza} />
            <Campo rotulo={natureza === "despesa" ? "Valor total (R$)" : "Valor (R$)"} name="valor" inputMode="decimal" placeholder="0,00" required autoFocus />
            <Selecao rotulo="Categoria" name="categoria_id" required>
              <OpcoesCategoria categorias={todas} tipo={natureza} />
            </Selecao>
            <Selecao rotulo="Conta ou cartão" name="conta_id">
              <optgroup label="Contas">
                {correntes.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </optgroup>
              {cartoes.length > 0 && (
                <optgroup label="Cartões">
                  {cartoes.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </optgroup>
              )}
            </Selecao>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Data da compra" name="data" type="date" defaultValue={hoje} required />
              {cartoes.length > 0 && natureza === "despesa" && (
                <Campo rotulo="Parcelas (cartão)" name="parcelas" type="number" min={1} max={48} defaultValue={1} />
              )}
            </div>
            <Campo rotulo="Descrição (opcional)" name="descricao" />
            <Botao type="submit" className="w-full">Salvar</Botao>
          </Formulario>
        )}
      </Cartao>
    </div>
  );
}
