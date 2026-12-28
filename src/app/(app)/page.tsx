import { Suspense } from "react";
import { carregarPainel } from "@/lib/dados";
import { formatarData, nomeMes } from "@/lib/dinheiro";
import { CabecalhoPagina, Cartao, Carregando, Indicador, Valor, Vazio } from "@/components/ui";
import { GraficoProjecao } from "@/components/grafico-projecao";
import Link from "next/link";

export default function Inicio() {
  return (
    <Suspense fallback={<Carregando />}>
      <Painel />
    </Suspense>
  );
}

async function Painel() {
  const { contas, categorias, saldosContas, saldosInvestimentos, projecao, proximasFaturas } = await carregarPainel();
  if (contas.length === 0) {
    return (
      <>
        <CabecalhoPagina sobretitulo="Visão geral" titulo="Bem-vindos 👋" descricao="Vamos montar o retrato das finanças da casa." />
        <Cartao titulo="Primeiro passo">
          <p className="text-sm text-muted-foreground">
            Cadastre as contas, cartões e investimentos com o <strong className="text-foreground">saldo de hoje</strong>.{" "}
            <Link className="font-semibold text-destaque hover:underline" href="/contas">Ir para Contas</Link>
          </p>
        </Cartao>
      </>
    );
  }

  const atual = projecao[0];
  const nome = new Map(categorias.raizes.map((c) => [c.id, c.nome]));
  const linhasOrcamento = atual.categorias
    .filter((c) => c.orcado > 0 || c.realizado + c.previsto !== 0)
    .sort((a, b) => b.orcado - a.orcado);
  const totalContas = saldosContas.reduce((s, x) => s + x.saldo, 0);
  const totalInvest = saldosInvestimentos.reduce((s, x) => s + x.saldo, 0);

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        sobretitulo="Visão geral"
        titulo={`Resumo de ${nomeMes(atual.mes)}`}
        descricao="Sobra prevista, saldos de hoje, faturas que vêm aí e a projeção dos próximos 12 meses."
      />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Indicador rotulo={`Sobra prevista · ${nomeMes(atual.mes)}`}>
          <Valor centavos={atual.sobra} sinal />
        </Indicador>
        <Indicador rotulo="Saldo em contas hoje">
          <Valor centavos={totalContas} />
        </Indicador>
        <Indicador rotulo="Investimentos">
          <Valor centavos={totalInvest} />
        </Indicador>
        <Cartao titulo="Próximas faturas" className="col-span-2 xl:col-span-1">
          {proximasFaturas.length ? (
            <ul className="space-y-0.5 text-sm">
              {proximasFaturas.map((f) => (
                <li key={f.id} className="flex justify-between gap-2">
                  <span className="truncate text-muted-foreground">{formatarData(f.dataVencimento)} · {f.cartao}</span>
                  <Valor centavos={f.aPagar} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma fatura prevista.</p>
          )}
        </Cartao>
      </div>

      <Cartao titulo="Projeção dos próximos 12 meses">
        <GraficoProjecao pontos={projecao.map(({ mes, sobra, saldoFinal }) => ({ mes, sobra, saldoFinal }))} />
        <details className="mt-3">
          <summary className="text-sm font-semibold text-destaque">Ver em tabela</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="num w-full text-right text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="text-left">Mês</th>
                  <th>Receitas</th>
                  <th>Despesas em conta</th>
                  <th>Faturas</th>
                  <th>Variáveis estimados</th>
                  <th>Aportes</th>
                  <th>Sobra</th>
                  <th>Saldo final</th>
                </tr>
              </thead>
              <tbody>
                {projecao.map((m) => (
                  <tr key={m.mes} className="border-t border-border-subtle">
                    <td className="py-2 text-left">{nomeMes(m.mes)}</td>
                    <td><Valor centavos={m.receitas} /></td>
                    <td><Valor centavos={m.despesasConta} /></td>
                    <td><Valor centavos={m.faturas} /></td>
                    <td><Valor centavos={m.variaveisEstimados} /></td>
                    <td><Valor centavos={m.aportes} /></td>
                    <td><Valor centavos={m.sobra} sinal /></td>
                    <td><Valor centavos={m.saldoFinal} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Cartao>

      <Cartao
        titulo={`Orçado × realizado · ${nomeMes(atual.mes)}`}
        acao={<Link href="/orcamento" className="text-sm font-semibold text-destaque hover:underline">Editar orçamento</Link>}
      >
        {linhasOrcamento.length === 0 ? (
          <Vazio>Defina o orçamento por categoria para acompanhar aqui.</Vazio>
        ) : (
          <ul className="space-y-3">
            {linhasOrcamento.map((c) => {
              const gasto = c.realizado + c.previsto;
              const semOrcamento = c.orcado === 0;
              const pct = semOrcamento ? 100 : Math.min(100, (gasto / c.orcado) * 100);
              const estourou = !semOrcamento && gasto > c.orcado;
              return (
                <li key={c.categoriaId}>
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <span>{nome.get(c.categoriaId)}</span>
                    <span className="text-right text-muted-foreground">
                      <Valor centavos={gasto} />
                      {semOrcamento ? (
                        <span className="text-muted-foreground"> · sem orçamento</span>
                      ) : (
                        <> de <Valor centavos={c.orcado} /></>
                      )}
                      {estourou && <span className="ml-1 font-medium text-negativo">· acima do orçado</span>}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-variant" aria-hidden>
                    <div
                      className={`h-2 rounded-full ${semOrcamento ? "bg-muted-foreground/30" : estourou ? "bg-negativo" : "bg-brand-teal"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    média dos últimos 3 meses: <Valor centavos={c.media3m} />
                    {c.previsto > 0 && <> · inclui <Valor centavos={c.previsto} /> previstos</>}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>
    </div>
  );
}
