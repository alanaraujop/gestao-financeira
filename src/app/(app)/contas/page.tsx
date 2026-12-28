import { Suspense } from "react";
import { carregarPainel, hoje as lerHoje } from "@/lib/dados";
import { formatarData } from "@/lib/dinheiro";
import { supabaseServidor } from "@/lib/supabase/server";
import { Formulario } from "@/components/formulario";
import { CabecalhoPagina, Botao, Campo, Cartao, Carregando, Selecao, Valor, Vazio } from "@/components/ui";
import { criarConta, informarSaldo, transferirInvestimento } from "../acoes";

export default function Contas() {
  return (
    <>
      <CabecalhoPagina sobretitulo="Planejamento" titulo="Contas" descricao="Contas correntes, investimentos e saldos de hoje." />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </>
  );
}

async function Conteudo() {
  const { saldosContas, saldosInvestimentos } = await carregarPainel();
  const db = await supabaseServidor();
  const { data: historico } = await db
    .from("saldos_informados")
    .select("conta_id, data, saldo_centavos")
    .order("data", { ascending: false });
  const hoje = await lerHoje();

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Cartao titulo="Contas correntes">
        {saldosContas.length === 0 ? (
          <Vazio>Nenhuma conta ainda.</Vazio>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {saldosContas.map(({ conta, saldo }) => (
              <li key={conta.id} className="flex justify-between py-2 text-sm">
                <span>{conta.nome}</span>
                <Valor centavos={saldo} sinal />
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Cartao titulo="Investimentos">
        {saldosInvestimentos.length === 0 ? (
          <Vazio>Nenhuma aplicação ainda.</Vazio>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {saldosInvestimentos.map(({ conta, saldo }) => {
              const ultimas = (historico ?? []).filter((h) => h.conta_id === conta.id).slice(0, 3);
              return (
                <li key={conta.id} className="py-2 text-sm">
                  <div className="flex justify-between">
                    <span>
                      {conta.nome}
                      {conta.tipo_aplicacao && <span className="text-muted-foreground"> · {conta.tipo_aplicacao}</span>}
                    </span>
                    <Valor centavos={saldo} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Saldos informados:{" "}
                    {ultimas.map((h) => `${formatarData(h.data)} ${(h.saldo_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`).join(" · ")}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>

      <Cartao titulo="Nova conta ou aplicação">
        <Formulario acao={criarConta} className="grid grid-cols-2 gap-3">
          <Campo rotulo="Nome" name="nome" placeholder="Nubank conta" required className="col-span-2" />
          <Selecao rotulo="Tipo" name="tipo" defaultValue="corrente">
            <option value="corrente">Conta corrente</option>
            <option value="investimento">Investimento</option>
          </Selecao>
          <Selecao rotulo="Instituição" name="instituicao" defaultValue="nubank">
            <option value="nubank">Nubank</option>
            <option value="santander">Santander</option>
            <option value="">Outra</option>
          </Selecao>
          <Campo rotulo="Tipo de aplicação (se investimento)" name="tipo_aplicacao" placeholder="CDB, Tesouro, Ações…" className="col-span-2" />
          <Campo rotulo="Saldo de hoje (R$)" name="saldo" inputMode="decimal" placeholder="0,00" required />
          <div className="flex items-end">
            <Botao type="submit" className="w-full">Adicionar</Botao>
          </div>
        </Formulario>
      </Cartao>

      <Cartao titulo="Atualizar saldo de investimento">
        {saldosInvestimentos.length === 0 ? (
          <Vazio>Cadastre uma aplicação primeiro.</Vazio>
        ) : (
          <Formulario acao={informarSaldo} className="grid grid-cols-2 gap-3">
            <Selecao rotulo="Aplicação" name="conta_id" className="col-span-2">
              {saldosInvestimentos.map(({ conta }) => (
                <option key={conta.id} value={conta.id}>{conta.nome}</option>
              ))}
            </Selecao>
            <Campo rotulo="Data" name="data" type="date" defaultValue={hoje} required />
            <Campo rotulo="Saldo (R$)" name="saldo" inputMode="decimal" required />
            <Botao type="submit" className="col-span-2">Salvar saldo</Botao>
          </Formulario>
        )}
      </Cartao>

      {saldosInvestimentos.length > 0 && saldosContas.length > 0 && (
        <Cartao titulo="Aporte ou resgate" className="md:col-span-2">
          <Formulario acao={transferirInvestimento} className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <Selecao rotulo="Movimento" name="sentido" defaultValue="aporte">
              <option value="aporte">Aporte</option>
              <option value="resgate">Resgate</option>
            </Selecao>
            <Selecao rotulo="Conta corrente" name="conta_corrente_id">
              {saldosContas.map(({ conta }) => (
                <option key={conta.id} value={conta.id}>{conta.nome}</option>
              ))}
            </Selecao>
            <Selecao rotulo="Aplicação" name="investimento_id">
              {saldosInvestimentos.map(({ conta }) => (
                <option key={conta.id} value={conta.id}>{conta.nome}</option>
              ))}
            </Selecao>
            <Campo rotulo="Data" name="data" type="date" defaultValue={hoje} required />
            <Campo rotulo="Valor (R$)" name="valor" inputMode="decimal" required />
            <div className="flex items-end">
              <Botao type="submit" className="w-full">Registrar</Botao>
            </div>
          </Formulario>
        </Cartao>
      )}
    </div>
  );
}
