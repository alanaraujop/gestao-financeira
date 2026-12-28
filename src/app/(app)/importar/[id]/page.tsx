import { Suspense } from "react";
import { notFound } from "next/navigation";
import { carregarCategorias, carregarContas } from "@/lib/dados";
import { formatarData, nomeMes } from "@/lib/dinheiro";
import { supabaseServidor } from "@/lib/supabase/server";
import { Formulario } from "@/components/formulario";
import { OpcoesCategoria } from "@/components/opcoes-categoria";
import { Aviso, Botao, Cartao, Carregando, Valor, estiloCampoCompacto } from "@/components/ui";
import { concluir, descartar } from "../acoes";

export default function Revisao({ params }: PageProps<"/importar/[id]">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

const sel = estiloCampoCompacto;

async function Conteudo({ params }: { params: PageProps<"/importar/[id]">["params"] }) {
  const { id } = await params;
  const db = await supabaseServidor();
  const [{ data: imp }, { data: itens }, contas, { todas }] = await Promise.all([
    db.from("importacoes").select("*, contas(nome, tipo), faturas(mes_referencia)").eq("id", id).maybeSingle(),
    db.from("importacao_itens").select("*, lancamentos!importacao_itens_duplicata_de_id_fkey(data, descricao, valor_centavos)").eq("importacao_id", id).order("ordem"),
    carregarContas(db),
    carregarCategorias(db),
  ]);
  if (!imp) notFound();
  const ehCartao = imp.contas?.tipo === "cartao";
  const cartoes = contas.filter((c) => c.tipo === "cartao");
  const investimentos = contas.filter((c) => c.tipo === "investimento");
  const lista = itens ?? [];
  const novos = lista.filter((i) => i.decisao === "importar").length;
  const dup = lista.filter((i) => i.duplicata_de_id).length;
  const semCategoria = lista.filter((i) => !i.categoria_id && i.tipo !== "pagamento_fatura").length;

  if (imp.status !== "revisao") {
    return <Cartao titulo={imp.arquivo_nome}><p className="text-sm text-muted-foreground">Esta importação já foi {imp.status === "concluida" ? "concluída" : "descartada"}.</p></Cartao>;
  }

  return (
    <Cartao
      titulo={
        <span>
          Revisar {imp.arquivo_nome} · {imp.contas?.nome}
          {imp.faturas && <> · fatura de {nomeMes(imp.faturas.mes_referencia.slice(0, 7))}</>}
        </span>
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">
        {lista.length} lançamentos: {novos} novos, {dup} parecem já existir, {semCategoria} sem categoria.
        {ehCartao && imp.total_arquivo_centavos !== null && <> Total da fatura no arquivo: <Valor centavos={imp.total_arquivo_centavos} />.</>}
      </p>
      {imp.aviso && <Aviso className="mb-3">{imp.aviso}</Aviso>}

      <Formulario acao={concluir} limparAoSalvar={false}>
        <input type="hidden" name="importacao_id" value={imp.id} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Data</th>
                <th className="font-medium">Descrição</th>
                <th className="text-right font-medium">Valor</th>
                <th className="pl-3 font-medium">O que fazer</th>
                {!ehCartao && <th className="font-medium">Tipo</th>}
                <th className="font-medium">Categoria</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((i) => {
                const existente = i.lancamentos;
                return (
                  <tr key={i.id} className="border-t border-border-subtle align-top">
                    <td className="num py-2 pr-2 text-muted-foreground">{formatarData(i.data)}</td>
                    <td className="max-w-64 py-2 pr-2">
                      <span className="block">{i.descricao_original}</span>
                      <span className="block text-xs text-muted-foreground">
                        {i.parcela_numero && <>parcela {i.parcela_numero}/{i.parcela_total}{i.parcelamento_existente_id ? " · parcelamento já cadastrado" : " · as próximas parcelas serão criadas"} · </>}
                        {i.origem_sugestao === "regra" && "categoria aprendida"}
                        {i.origem_sugestao === "llm" && `sugestão da IA (${Math.round((i.confianca ?? 0) * 100)}%)`}
                      </span>
                      {existente && (
                        <span className="mt-1 block rounded-lg bg-alerta/10 px-2 py-1 text-xs text-foreground">
                          Parece ser “{existente.descricao}” de {formatarData(existente.data)} (<Valor centavos={existente.valor_centavos} />)
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right"><Valor centavos={i.valor_centavos} sinal /></td>
                    <td className="py-2 pl-3">
                      <select name={`decisao_${i.id}`} defaultValue={i.decisao ?? "importar"} className={sel} aria-label="O que fazer">
                        <option value="importar">Importar</option>
                        {i.duplicata_de_id && <option value="mesclar">É o mesmo (juntar)</option>}
                        <option value="ignorar">Ignorar</option>
                      </select>
                    </td>
                    {!ehCartao && (
                      <td className="py-2 pr-2">
                        <select name={`tipo_${i.id}`} defaultValue={i.tipo ?? "gasto"} className={sel} aria-label="Tipo">
                          <option value="gasto">Gasto</option>
                          <option value="receita">Receita</option>
                          <option value="pagamento_fatura">Pagamento de fatura</option>
                          <option value="aporte">Aporte</option>
                          <option value="resgate">Resgate</option>
                        </select>
                        {(cartoes.length > 0 || investimentos.length > 0) && (
                          <select
                            name={`destino_${i.id}`}
                            defaultValue={
                              i.tipo === "pagamento_fatura"
                                ? cartoes.find((c) => c.conta_pagamento_id === imp.conta_id)?.id ?? cartoes[0]?.id ?? ""
                                : i.tipo === "aporte" || i.tipo === "resgate"
                                  ? investimentos[0]?.id ?? ""
                                  : ""
                            }
                            className={`${sel} mt-1 block`} aria-label="Cartão ou aplicação">
                            <option value="">— cartão / aplicação —</option>
                            {cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                            {investimentos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                          </select>
                        )}
                      </td>
                    )}
                    <td className="py-2">
                      {ehCartao && <input type="hidden" name={`tipo_${i.id}`} value={i.tipo ?? "gasto"} />}
                      <select name={`categoria_${i.id}`} defaultValue={i.categoria_id ?? ""} className={`${sel} max-w-52`} aria-label="Categoria">
                        <option value="">— sem categoria —</option>
                        <OpcoesCategoria categorias={todas} tipo="despesa" />
                        <OpcoesCategoria categorias={todas} tipo="receita" />
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Botao type="submit">Concluir importação</Botao>
          <span className="text-xs text-muted-foreground">As categorias escolhidas ficam aprendidas para as próximas importações.</span>
        </div>
      </Formulario>
      <form action={descartar} className="mt-2">
        <input type="hidden" name="importacao_id" value={imp.id} />
        <Botao variante="perigo" type="submit">Descartar importação</Botao>
      </form>
    </Cartao>
  );
}
