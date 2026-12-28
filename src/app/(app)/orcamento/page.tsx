import { Suspense } from "react";
import { carregarPainel } from "@/lib/dados";
import { nomeMes } from "@/lib/dinheiro";
import { Formulario } from "@/components/formulario";
import { CabecalhoPagina, Botao, Campo, Cartao, Carregando, Selecao, Valor } from "@/components/ui";
import { criarCategoria, definirContaHabitual, definirOrcamento, editarCategoria, removerCategoria } from "../acoes";

export default function Orcamento() {
  return (
    <>
      <CabecalhoPagina sobretitulo="Planejamento" titulo="Orçamento" descricao="Quanto cada categoria pode gastar por mês, a partir do mês escolhido." />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </>
  );
}

async function Conteudo() {
  const { categorias, contas, projecao } = await carregarPainel();
  const atual = projecao[0];
  const porCat = new Map(atual.categorias.map((c) => [c.categoriaId, c]));
  const formasPagamento = contas.filter((c) => c.tipo !== "investimento");
  const raizes = categorias.raizes.filter((c) => c.tipo !== "receita");
  const receitas = categorias.raizes.filter((c) => c.tipo === "receita");

  return (
    <div className="flex flex-col gap-6">
      <Cartao titulo="Orçamento mensal por categoria">
        <p className="mb-3 text-sm text-muted-foreground">
          O valor vale do mês escolhido em diante, até você mudar de novo. A forma de pagamento habitual diz em que mês o
          gasto estimado sai do caixa: na hora (conta) ou pela fatura (cartão).
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Categoria</th>
                <th className="font-medium">Média 3 meses</th>
                <th className="font-medium">Gasto em {nomeMes(atual.mes)}</th>
                <th className="font-medium">Orçado</th>
                <th className="font-medium">Forma habitual</th>
              </tr>
            </thead>
            <tbody>
              {raizes.map((c) => {
                const p = porCat.get(c.id);
                return (
                  <tr key={c.id} className="border-t border-border-subtle align-middle">
                    <td className="py-2 pr-2">
                      <span>{c.nome}</span>
                      {c.tipo === "investimento" && <span className="ml-1 text-xs text-muted-foreground">(investimento)</span>}
                      {c.sistema ? null : (
                        <details className="mt-1 text-xs">
                          <summary className="cursor-pointer text-destaque hover:underline">Editar</summary>
                          <Formulario acao={editarCategoria} limparAoSalvar={false} className="mt-2 flex flex-wrap items-center gap-1">
                            <input type="hidden" name="categoria_id" value={c.id} />
                            <input name="nome" defaultValue={c.nome} required aria-label="Nome do item" className="w-40 rounded border border-borda-campo px-2 py-1" />
                            <select name="tipo" defaultValue={c.tipo} aria-label="Tipo do item" className="rounded border border-borda-campo px-1 py-1">
                              <option value="despesa">Despesa</option>
                              <option value="investimento">Investimento</option>
                            </select>
                            <Botao variante="link" type="submit">Salvar</Botao>
                          </Formulario>
                          <details className="mt-2">
                            <summary className="cursor-pointer text-negativo hover:underline">Remover</summary>
                            <Formulario acao={removerCategoria} className="mt-1 flex flex-col gap-1">
                              <input type="hidden" name="categoria_id" value={c.id} />
                              <p className="max-w-64 text-muted-foreground">
                                O orçamento deste item é apagado. Lançamentos antigos continuam com ele; ele só deixa de
                                aparecer nas listas.
                              </p>
                              <Botao variante="perigo" type="submit">Remover “{c.nome}”</Botao>
                            </Formulario>
                          </details>
                        </details>
                      )}
                    </td>
                    <td className="pr-2 text-muted-foreground"><Valor centavos={p?.media3m ?? 0} /></td>
                    <td className="pr-2 text-muted-foreground"><Valor centavos={(p?.realizado ?? 0) + (p?.previsto ?? 0)} /></td>
                    <td className="pr-2">
                      <Formulario acao={definirOrcamento} limparAoSalvar={false} className="flex items-center gap-1">
                        <input type="hidden" name="categoria_id" value={c.id} />
                        <input
                          name="valor"
                          inputMode="decimal"
                          defaultValue={p?.orcado ? (p.orcado / 100).toFixed(2).replace(".", ",") : ""}
                          placeholder="0,00"
                          aria-label={`Orçamento de ${c.nome}`}
                          className="num w-24 rounded border border-borda-campo px-2 py-1"
                        />
                        <input
                          name="a_partir_de"
                          type="month"
                          defaultValue={atual.mes}
                          aria-label="A partir de"
                          className="rounded border border-borda-campo px-1 py-1 text-xs"
                        />
                        <Botao variante="link" type="submit">Salvar</Botao>
                      </Formulario>
                    </td>
                    <td>
                      {c.tipo === "despesa" ? (
                        <Formulario acao={definirContaHabitual} limparAoSalvar={false} className="flex items-center gap-1">
                          <input type="hidden" name="categoria_id" value={c.id} />
                          <select
                            name="conta_habitual_id"
                            defaultValue={c.conta_habitual_id ?? ""}
                            aria-label={`Forma habitual de ${c.nome}`}
                            className="rounded border border-borda-campo px-1 py-1 text-xs"
                          >
                            <option value="">Conta (sai no mês)</option>
                            {formasPagamento.filter((f) => f.tipo === "cartao").map((f) => (
                              <option key={f.id} value={f.id}>{f.nome}</option>
                            ))}
                          </select>
                          <Botao variante="link" type="submit">Ok</Botao>
                        </Formulario>
                      ) : (
                        <span className="text-xs text-muted-foreground">sai antes da sobra</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Para tirar o orçamento de um item, apague o valor e salve.</p>

        <section className="mt-6 border-t border-border-subtle pt-4">
          <h3 className="mb-2 text-sm font-semibold text-foreground">Novo item</h3>
          <Formulario acao={criarCategoria} className="flex flex-wrap items-end gap-3">
            <Campo rotulo="Nome" name="nome" required placeholder="Ex.: Academia" />
            <Selecao rotulo="Tipo" name="tipo" defaultValue="despesa">
              <option value="despesa">Despesa</option>
              <option value="investimento">Investimento</option>
            </Selecao>
            <Campo rotulo="Orçado por mês (opcional)" name="valor" inputMode="decimal" placeholder="0,00" className="w-40" />
            <Campo rotulo="A partir de" name="a_partir_de" type="month" defaultValue={atual.mes} />
            <Botao type="submit">Adicionar</Botao>
          </Formulario>
        </section>
      </Cartao>

      <Cartao titulo="Categorias de receita">
        <p className="mb-3 text-sm text-muted-foreground">
          Usadas nas receitas fixas e nos lançamentos de entrada. Não têm orçamento.
        </p>
        {receitas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma categoria de receita ainda.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {receitas.map((c) => (
              <li key={c.id} className="py-2">
                <span>{c.nome}</span>
                {c.sistema ? null : (
                  <details className="mt-1 text-xs">
                    <summary className="cursor-pointer text-destaque hover:underline">Editar</summary>
                    <Formulario acao={editarCategoria} limparAoSalvar={false} className="mt-2 flex flex-wrap items-center gap-1">
                      <input type="hidden" name="categoria_id" value={c.id} />
                      <input name="nome" defaultValue={c.nome} required aria-label="Nome da categoria" className="w-40 rounded border border-borda-campo px-2 py-1" />
                      <Botao variante="link" type="submit">Salvar</Botao>
                    </Formulario>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-negativo hover:underline">Remover</summary>
                      <Formulario acao={removerCategoria} className="mt-1 flex flex-col gap-1">
                        <input type="hidden" name="categoria_id" value={c.id} />
                        <p className="max-w-64 text-muted-foreground">
                          Lançamentos e receitas fixas antigas continuam com ela; ela só deixa de aparecer nas listas.
                        </p>
                        <Botao variante="perigo" type="submit">Remover “{c.nome}”</Botao>
                      </Formulario>
                    </details>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}

        <section className="mt-6 border-t border-border-subtle pt-4">
          <h3 className="mb-2 text-sm font-semibold text-foreground">Nova categoria de receita</h3>
          <Formulario acao={criarCategoria} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="tipo" value="receita" />
            <Campo rotulo="Nome" name="nome" required placeholder="Ex.: Aluguel recebido" />
            <Botao type="submit">Adicionar</Botao>
          </Formulario>
        </section>
      </Cartao>
    </div>
  );
}
