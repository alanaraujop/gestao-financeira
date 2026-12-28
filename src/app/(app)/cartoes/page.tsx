import { Suspense } from "react";
import Link from "next/link";
import { carregarContas, hoje as lerHoje } from "@/lib/dados";
import { formatarData, nomeMes } from "@/lib/dinheiro";
import { supabaseServidor } from "@/lib/supabase/server";
import { mesDe, somarMeses } from "@/dominio/datas";
import { faturasProjetadas } from "@/dominio/faturas";
import { Formulario } from "@/components/formulario";
import { CabecalhoPagina, Aviso, Botao, Campo, Cartao, Carregando, Etiqueta, Selecao, Valor, Vazio } from "@/components/ui";
import { ajustarDatasFatura, criarCartao, excluirLancamento, pagarFatura } from "../acoes";

export default function Cartoes({ searchParams }: PageProps<"/cartoes">) {
  return (
    <>
      <CabecalhoPagina sobretitulo="Dia a dia" titulo="Cartões" descricao="Faturas mês a mês, parcelas e pagamentos." />
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

type Situacao = "aberta" | "fechada" | "paga" | "vencida" | "futura";

function situacao(
  hoje: string,
  f: { id: string; data_fechamento: string; data_vencimento: string },
  emAberto: number,
  devido: number,
  idAberta: string | undefined,
): Situacao {
  if (hoje > f.data_vencimento) return emAberto > 0 ? "vencida" : "paga";
  if (devido > 0 && emAberto === 0) return "paga";
  if (hoje > f.data_fechamento) return "fechada";
  return f.id === idAberta ? "aberta" : "futura";
}

const ROTULO: Record<Situacao, { texto: string; tom: "info" | "alerta" | "negativo" | "positivo" | "neutro" }> = {
  aberta: { texto: "aberta", tom: "info" },
  fechada: { texto: "fechada · a pagar", tom: "alerta" },
  paga: { texto: "paga", tom: "positivo" },
  vencida: { texto: "vencida com saldo", tom: "negativo" },
  futura: { texto: "futura", tom: "neutro" },
};

async function Conteudo({ searchParams }: { searchParams: PageProps<"/cartoes">["searchParams"] }) {
  const sp = await searchParams;
  const hoje = await lerHoje();
  const db = await supabaseServidor();
  const contas = await carregarContas(db);
  const cartoes = contas.filter((c) => c.tipo === "cartao");
  const correntes = contas.filter((c) => c.tipo === "corrente");
  const cartao = cartoes.find((c) => c.id === sp.cartao) ?? cartoes[0];

  const novoCartao = (
    <Cartao titulo="Novo cartão">
      <Formulario acao={criarCartao} className="grid grid-cols-2 gap-3">
        <Campo rotulo="Nome" name="nome" placeholder="Nubank cartão" required className="col-span-2" />
        <Selecao rotulo="Instituição" name="instituicao" defaultValue="nubank">
          <option value="nubank">Nubank</option>
          <option value="santander">Santander</option>
          <option value="">Outra</option>
        </Selecao>
        <Selecao rotulo="Pago pela conta" name="conta_pagamento_id">
          {correntes.map((c) => (
            <option key={c.id} value={c.id}>{c.nome}</option>
          ))}
        </Selecao>
        <Campo rotulo="Dia de fechamento" name="dia_fechamento" type="number" min={1} max={31} required />
        <Campo rotulo="Dia de vencimento" name="dia_vencimento" type="number" min={1} max={31} required />
        <Botao type="submit" className="col-span-2">Adicionar cartão</Botao>
      </Formulario>
    </Cartao>
  );

  if (!cartao) {
    return <div className="max-w-md">{novoCartao}</div>;
  }

  const [{ data: faturas, error: e1 }, { data: lancs, error: e2 }] = await Promise.all([
    db.from("faturas").select("*").eq("cartao_id", cartao.id).order("mes_referencia"),
    db
      .from("lancamentos")
      .select("id, data, valor_centavos, natureza, descricao, fatura_id, parcelamento_id, recorrencia_id, status, categorias(nome)")
      .eq("conta_id", cartao.id)
      .order("data"),
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);

  const sit = new Map(
    faturasProjetadas(
      faturas!.map((f) => ({
        id: f.id,
        cartaoId: f.cartao_id,
        mesReferencia: f.mes_referencia.slice(0, 7),
        dataFechamento: f.data_fechamento,
        dataVencimento: f.data_vencimento,
      })),
      lancs!.map((l) => ({ faturaId: l.fatura_id!, valor: l.valor_centavos, ehPagamento: l.natureza === "transferencia" })),
      hoje,
    ).map((s) => [s.faturaId, s]),
  );

  const mesHoje = mesDe(hoje);
  const visiveis = faturas!.filter((f) => {
    const m = f.mes_referencia.slice(0, 7);
    return m >= somarMeses(mesHoje, -3) && m <= somarMeses(mesHoje, 12);
  });
  // a fatura que está recebendo as compras de hoje
  const idAberta = faturas!.find((f) => f.data_fechamento >= hoje)?.id;
  const padrao =
    visiveis.find((f) => f.data_vencimento >= hoje) ?? visiveis.at(-1);
  const sel = visiveis.find((f) => f.id === sp.fatura) ?? padrao;
  const doSel = sel ? lancs!.filter((l) => l.fatura_id === sel.id) : [];
  const sSel = sel ? sit.get(sel.id)! : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1">
        {cartoes.map((c) => (
          <Link
            key={c.id}
            href={`?cartao=${c.id}`}
            className={`rounded-lg px-3 py-1.5 text-sm ${c.id === cartao.id ? "bg-surface-variant font-semibold text-foreground border border-brand-teal/40" : "border border-border-subtle text-muted-foreground hover:text-foreground"}`}
          >
            {c.nome}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <Cartao titulo={`Faturas · fecha dia ${cartao.dia_fechamento}, vence dia ${cartao.dia_vencimento}`}>
          {visiveis.length === 0 ? (
            <Vazio>Nenhuma compra neste cartão ainda.</Vazio>
          ) : (
            <ul className="space-y-1">
              {visiveis.map((f) => {
                const s = sit.get(f.id)!;
                const st = situacao(hoje, f, s.emAberto, s.devido, idAberta);
                return (
                  <li key={f.id}>
                    <Link
                      href={`?cartao=${cartao.id}&fatura=${f.id}`}
                      className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${sel?.id === f.id ? "bg-brand-teal/10 ring-1 ring-brand-teal/40" : "hover:bg-surface-variant"}`}
                    >
                      <span>
                        {nomeMes(f.mes_referencia.slice(0, 7))}
                        <Etiqueta tom={ROTULO[st].tom} className="ml-2">{ROTULO[st].texto}</Etiqueta>
                      </span>
                      <Valor centavos={Math.max(0, s.devido)} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>

        {sel && sSel && (
          <Cartao titulo={`Fatura de ${nomeMes(sel.mes_referencia.slice(0, 7))} · fecha ${formatarData(sel.data_fechamento)}, vence ${formatarData(sel.data_vencimento)}`}>
            <dl className="mb-4 grid grid-cols-3 gap-2 text-sm">
              <div><dt className="text-xs text-muted-foreground">Valor da fatura</dt><dd><Valor centavos={Math.max(0, sSel.devido)} className="font-semibold" /></dd></div>
              <div><dt className="text-xs text-muted-foreground">Pago</dt><dd><Valor centavos={sSel.pago} /></dd></div>
              <div><dt className="text-xs text-muted-foreground">Em aberto</dt><dd><Valor centavos={sSel.emAberto} className="font-semibold" /></dd></div>
            </dl>
            {sSel.vencida && sSel.emAberto > 0 && (
              <Aviso className="mb-3">
                <Valor centavos={sSel.emAberto} /> não foram pagos e passaram para a fatura seguinte (o banco costuma cobrar juros).
              </Aviso>
            )}
            {sel.total_arquivo_centavos !== null && (
              <Aviso tom={sel.total_arquivo_centavos === sSel.devido ? "positivo" : "alerta"} className="mb-3">
                Total no arquivo do banco: <Valor centavos={sel.total_arquivo_centavos} />
                {sel.total_arquivo_centavos === sSel.devido
                  ? " · confere com o calculado."
                  : <> · diferença de <Valor centavos={sel.total_arquivo_centavos - sSel.devido} />.</>}
              </Aviso>
            )}

            {doSel.length === 0 ? (
              <Vazio>Sem lançamentos nesta fatura.</Vazio>
            ) : (
              <ul className="mb-4 divide-y divide-border-subtle">
                {doSel.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-1.5 text-sm">
                    <span className="num w-11 text-muted-foreground">{formatarData(l.data)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{l.descricao}</span>
                      <span className="block text-xs text-muted-foreground">
                        {l.natureza === "transferencia" ? "Pagamento" : l.categorias?.nome ?? "Sem categoria"}
                        {l.recorrencia_id && " · fixo"}
                      </span>
                    </span>
                    <Valor centavos={l.valor_centavos} />
                    {!l.recorrencia_id && (
                      <form action={excluirLancamento}>
                        <input type="hidden" name="id" value={l.id} />
                        <Botao variante="perigo" type="submit" title={l.parcelamento_id ? "Exclui todas as parcelas" : undefined}>
                          Excluir{l.parcelamento_id ? " compra" : ""}
                        </Botao>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2">
              <Formulario acao={pagarFatura} className="flex flex-col gap-2">
                <p className="text-sm font-medium">Registrar pagamento</p>
                <input type="hidden" name="fatura_id" value={sel.id} />
                <Campo rotulo="Valor (R$)" name="valor" inputMode="decimal" defaultValue={sSel.emAberto > 0 ? (sSel.emAberto / 100).toFixed(2).replace(".", ",") : ""} required />
                <div className="grid grid-cols-2 gap-2">
                  <Campo rotulo="Data" name="data" type="date" defaultValue={hoje < sel.data_vencimento ? hoje : sel.data_vencimento} required />
                  <Selecao rotulo="Da conta" name="conta_id" defaultValue={cartao.conta_pagamento_id ?? undefined}>
                    {correntes.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </Selecao>
                </div>
                <Botao type="submit">Pagar</Botao>
                <p className="text-xs text-muted-foreground">Pagamento parcial: o que faltar vai para a próxima fatura.</p>
              </Formulario>
              <Formulario acao={ajustarDatasFatura} limparAoSalvar={false} className="flex flex-col gap-2">
                <p className="text-sm font-medium">Ajustar datas desta fatura</p>
                <input type="hidden" name="fatura_id" value={sel.id} />
                <Campo rotulo="Fechamento" name="data_fechamento" type="date" defaultValue={sel.data_fechamento} required />
                <Campo rotulo="Vencimento" name="data_vencimento" type="date" defaultValue={sel.data_vencimento} required />
                <Botao variante="secundario" type="submit">Salvar datas</Botao>
              </Formulario>
            </div>
          </Cartao>
        )}
      </div>

      <div className="max-w-md">{novoCartao}</div>
    </div>
  );
}
