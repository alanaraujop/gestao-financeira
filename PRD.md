# Gestão Financeira — Documento de Requisitos (PRD)

_Versão 1 — 26/12/2026_

## 1. Contexto e objetivo

Web app para a gestão financeira de uma casa. Ele responde a duas perguntas: **"como estamos este mês?"** e **"como vai ficar nos próximos 12 meses?"**. O sistema é para uso real no dia a dia.

## 2. Usuários e acesso

- Finanças compartilhadas da casa, acessadas com **um único login**.
- Caixa único: não há titular por conta ou cartão, divisão de gastos nem acerto entre pessoas.
- Não há lançamentos ou contas privados.

## 3. Plataforma e stack

- Web app responsivo, instalável no celular como **PWA**.
- Next.js com TypeScript.
- Supabase: Postgres e autenticação.
- Deploy na Vercel.
- API da Claude para o apoio na importação.

## 4. Fases de entrega

1. **Fase 1:** gastos fixos e variáveis, receitas, categorias, orçamento e projeção.
2. **Fase 2:** cartões de crédito, faturas, parcelamentos e pagamentos de fatura.
3. **Fase 3:** investimentos.

## 5. Requisitos funcionais

### 5.1 Categorias
- Lista padrão (moradia, mercado, transporte, lazer...), editável.
- Até dois níveis, como "Alimentação > Restaurante".
- O orçamento é definido por categoria de primeiro nível.
- Categorias próprias para encargos de cartão: IOF, anuidade, juros e estornos.

### 5.2 Receitas
- **Recorrentes**, como salários: cadastradas uma vez, geram uma previsão mensal para confirmar ou ajustar.
- **Avulsas:** lançamento manual.

### 5.3 Gastos fixos
- Recorrência cadastrada uma vez, que gera um lançamento previsto todo mês para confirmar ou ajustar o valor.
- **Vigência:** uma mudança de valor vale do mês escolhido em diante, sem alterar o histórico.
- Pode ser encerrado, por exemplo ao cancelar uma assinatura.
- A forma de pagamento pode ser a conta ou o cartão.

### 5.4 Gastos variáveis
- Lançamento manual.
- **Lançamento rápido** no celular: valor, categoria e forma de pagamento.
- Importação de arquivos (ver 5.8).

### 5.5 Contas bancárias
- Contas Nubank e Santander.
- Cada conta tem saldo, que é conferido com o extrato importado.
- Transferências entre contas próprias não contam como gasto nem como receita.

### 5.6 Cartões de crédito
- Vários cartões, cada um com **dia de fechamento** e **dia de vencimento**.
- O sistema decide sozinho em qual fatura cai cada compra. Uma compra feita depois do fechamento vai para a fatura seguinte.
- **Compras parceladas:** uma compra em N parcelas vira N lançamentos, um em cada fatura futura, com a indicação "parcela k/N".
- **Pagamento da fatura:**
  - registra valor, data e conta de origem;
  - aceita pagamento parcial ou mínimo, e o saldo restante vai para a fatura seguinte;
  - é uma transferência da conta para o cartão, para que os gastos não sejam contados em dobro.
- **Conferência na importação:** o total do arquivo é comparado com o total calculado pelo sistema, e a diferença é exibida.
- Estornos, IOF, anuidade e juros são lançamentos normais, com categoria própria.
- **Fora do escopo:** acompanhamento do limite do cartão.

### 5.7 Investimentos
- Cada aplicação é cadastrada com nome e tipo (CDB, Tesouro, ações...).
- O saldo é atualizado à mão, e o sistema guarda o histórico desses saldos.
- **Aportes:** planejados no orçamento e comparados com o realizado.
- **Resgates:** contam como transferência de volta para a conta, não como receita do orçamento.

### 5.8 Importação de arquivos
- Formatos CSV e OFX de Nubank e Santander, para cartão e conta.
- Apoio de LLM (API da Claude), sempre como **sugestão** numa tela de revisão antes de gravar:
  - sugerir a categoria;
  - apontar possíveis duplicatas com lançamentos manuais (mesmo valor e data próxima);
  - identificar parcelas, como "PARC 03/10".
- O sistema aprende com as correções: estabelecimentos já categorizados não passam pelo LLM.
- **Privacidade:** para a API vão só a descrição, o valor e a data, nunca dados de conta.

### 5.9 Orçamento e projeção
- O orçamento é mensal, por categoria de primeiro nível, e **não acumula** sobra para o mês seguinte.
- **Projeção dos 12 meses seguintes**, calculada assim:
  `sobra = receitas previstas − fixos − parcelas comprometidas − variáveis estimados − aporte planejado`
- **Variáveis estimados:** usam o valor orçado, com a média real dos últimos 3 meses exibida ao lado.
- **A sobra é calculada pelo caixa:** as compras no cartão entram no mês em que a fatura vence.
- Há uma visão separada de **gastos pelo mês da compra**, para análise.
- **Investimento:** é uma linha própria do orçamento, descontada antes da sobra ("pague-se primeiro").

### 5.10 Tela inicial
- Sobra prevista do mês atual
- Orçado contra realizado por categoria
- Próximas faturas, com os valores
- Saldo dos investimentos
- Gráfico da projeção dos 12 meses seguintes

### 5.11 Ponto de partida
- O usuário informa o **saldo de hoje** de cada conta e investimento.
- O sistema importa gastos e receitas dos **últimos 3 meses**, que:
  - reconstroem os saldos passados;
  - alimentam as médias de gasto;
  - treinam o categorizador;
  - trazem as parcelas em andamento.

### 5.12 Dados
- Exportação completa em CSV a qualquer momento.
- Backup feito pelo próprio Supabase.

## 6. Fora do escopo da primeira versão

- Limite do cartão
- Avisos e alertas de vencimento ou de orçamento
- Open Finance
- Cotações automáticas e rentabilidade de investimentos

## 7. Pendências técnicas

- Levantar os formatos de exportação de Nubank e Santander, para cartão e conta, em CSV e OFX.
