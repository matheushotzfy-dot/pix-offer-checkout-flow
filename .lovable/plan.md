# Modo créditos liga/desliga, rastreio caprichado e revisão geral

## Objetivo

1. Um interruptor no painel administrativo para ligar e desligar a cobrança por créditos em toda a plataforma.
2. Garantir que todo pedido recebido apareça no rastreio com endereço, produtos, valores, descrições e fotos corretos.
3. Mostrar com clareza quantos rastreios cada conta tem.
4. Revisar o site inteiro e fechar as falhas encontradas.

O andamento do rastreio (trechos de estrada, tentativas de entrega, reembolso, confirmação de entrega pelo painel) continua exatamente como está.

## 1. Modo créditos

- Nova área "Cobrança" no painel administrativo com um interruptor único: **Modo créditos ligado / desligado**. Vale para todas as lojas.
- **Ligado** (como hoje): cada pedido enviado consome 1 crédito; sem saldo, o pedido é recusado.
- **Desligado**: os pedidos entram sem consumir crédito e sem exigir saldo, porque o R$ 1 por venda já é descontado na plataforma de pagamentos de vocês. O saldo que as lojas já têm fica guardado, intacto, para quando o modo voltar.
- Com o modo desligado, o painel da loja esconde a compra de créditos e os avisos de saldo, e a documentação deixa de falar em créditos e no erro "sem saldo".
- Cada pedido fica marcado como "cobrado por crédito" ou "sem crédito", para vocês conferirem depois com o que a plataforma de pagamentos descontou.
- Trocar o interruptor pede confirmação e fica registrado (quem trocou e quando).

## 2. Rastreio sem erro nos dados

O que encontrei hoje, conferindo o código:

- O rastreio mostra nome, foto e quantidade de cada produto, mas **não mostra o valor de cada produto nem a descrição** — esses dados chegam e são guardados, só não são exibidos.
- O sistema não confere se a soma dos produtos bate com o total do pedido.
- O sistema não confere se o CEP pertence ao estado informado. Como a rota do rastreio é montada pelo estado, um estado errado gera o trajeto errado.

O que será feito:

- Rastreio, e-mails e página de reembolso passam a mostrar valor e descrição de cada produto, além de nome, foto e quantidade.
- Pedido com CEP que não pertence ao estado informado é recusado com mensagem clara, para o vendedor corrigir no checkout dele.
- Quando os produtos trazem valor, a soma precisa ser compatível com o total (o total pode ser maior, por causa do frete; nunca menor).
- Nome, cidade, bairro e rua passam por limpeza (espaços duplicados, caracteres invisíveis) antes de serem gravados.
- Foto que não carregar no rastreio mostra uma imagem neutra de pacote, em vez de um espaço quebrado.
- Testes automáticos novos cobrindo: um produto, vários produtos, com e sem valor por item, descrição longa, CEP de outro estado, soma incompatível, reenvio do mesmo pedido, e pedido com o modo créditos ligado e desligado.
- Conferência final no navegador com pedidos de exemplo em estados diferentes, comparando o que foi enviado com o que aparece no rastreio.

## 3. Quantos rastreios tem cada conta

- Lista de lojas no painel administrativo com: rastreios no total, hoje, nos últimos 7 e 30 dias, entregues, cancelados, saldo de créditos e data do último pedido. Com busca e ordenação.
- Ao abrir uma loja: os mesmos números, os últimos pedidos e as últimas chamadas com erro.
- Resumo geral: total de rastreios da plataforma por dia e por loja, separando "cobrado por crédito" e "sem crédito".
- Painel da loja: o vendedor vê os próprios totais (hoje, 7 dias, 30 dias, total).
- Esses números passam a ser calculados no servidor. Hoje o painel administrativo baixa todos os pedidos para o navegador e conta lá, o que fica lento e pesado conforme o volume cresce.

## 4. Revisão geral e blindagem

Falhas já confirmadas nesta análise, que serão corrigidas primeiro:

- **Rotinas internas abertas a quem não está logado.** Hoje qualquer visitante consegue acionar a rotina que apaga dados de pedidos não pagos, as rotinas da fila de e-mails (colocar, ler e apagar mensagens) e os relatórios antigos da loja (funil, gateways, etc.). Todas serão fechadas para uso apenas interno ou de administrador.
- **Cadastro sem confirmação de e-mail** (escolha feita hoje para criar a conta de administrador): uma mesma pessoa pode criar várias contas e várias lojas. Será limitado a uma loja por conta. Reativar a confirmação fica para quando o envio de e-mails estiver ligado.
- **Chave da loja**: o dono da loja consegue hoje gravar qualquer texto como chave. Passa a ser gerada só pelo sistema, sempre longa e aleatória.

Depois, revisão arquivo por arquivo, nesta ordem:

1. Recebimento de pedidos, créditos e compra de créditos.
2. Rastreio, entrega e reembolso (apenas leitura e correção de erro; sem mudar comportamento).
3. Painel administrativo e painel da loja (quem pode ver e fazer o quê).
4. Cadastro, login e suporte (incluindo envio de imagens).
5. Páginas públicas e documentação (textos, links, exemplos que realmente funcionam).
6. Funções antigas da loja de guarda-chuva que continuam instaladas: as que não servem mais ao rastreio serão desligadas.

Cada problema encontrado é corrigido e entra numa lista final entregue a vocês, separada em "corrigido" e "depende de vocês". Ao final rodo a verificação de segurança completa da plataforma e todos os testes.

## Ordem de execução

1. Fechar as rotinas internas abertas (falha mais grave).
2. Modo créditos: interruptor, regra no recebimento, telas e documentação.
3. Dados do rastreio: validações novas, valor e descrição na tela, testes.
4. Contagem de rastreios por conta nos dois painéis.
5. Revisão arquivo por arquivo e correções.
6. Verificação de segurança completa, testes e conferência no navegador.

## Continua dependendo de vocês

- Credenciais de pagamento para a compra de créditos por PIX.
- Ligar o envio de e-mails.
- Endereço definitivo do site para os links de rastreio.

## Detalhes técnicos

- Interruptor: chave `CREDIT_MODE_ENABLED` na tabela `configurations` (só admin lê/escreve), lida dentro das RPCs `ingest_credit_available` e `consume_credit_and_create_order` na mesma transação, para não haver corrida entre a troca e um pedido em andamento. Sem linha gravada = ligado.
- Nova coluna anulável-com-padrão em `orders`: `billing_mode text not null default 'credit' check in ('credit','external')`. Com o modo desligado a RPC não toca em `credit_wallets` nem grava `credit_transactions`; `credits_remaining` na resposta do `track-ingest` vira `null` e a resposta inclui `billing_mode`.
- Troca do interruptor por RPC `admin_set_credit_mode(p_enabled boolean)` com checagem `private.has_role(auth.uid(),'admin')`, gravando em tabela de auditoria `admin_audit_log` (RLS: só admin lê; sem escrita direta).
- Leitura pública do modo por RPC `credit_mode_enabled()` (retorna só o booleano) para painel da loja e documentação.
- `_shared/seller-order.ts`: tabela de faixas de CEP por UF (módulo puro, sem chamada externa), soma dos itens ≤ total, normalização de texto. `SellerEmailItem` e `sellerItems()` passam a carregar `amount_cents` e `description`; `track-order` devolve ambos; `Rastreio.tsx` só acrescenta as duas linhas no bloco de itens (linha do tempo, mapa e reembolso intocados; `_shared/tracking-timeline.ts` e `_shared/logistics-hubs.ts` sem alteração).
- Estatísticas: RPC `admin_store_stats()` (agregado por loja em SQL, checagem de admin) e ampliação de `store_order_stats()`; `adminData.ts` deixa de paginar `orders` inteiro e a lista de pedidos do admin passa a ser paginada no servidor.
- Blindagem: `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` em `purge_unpaid_order_pii`, `enqueue_email`, `read_email_batch`, `delete_email`, `move_to_dlq`, `email_queue_dispatch`, `email_queue_wake`; funções `admin_*` de relatório ficam só para `authenticated` com checagem de papel no corpo. Confirmado por consulta: hoje `anon` tem EXECUTE em todas elas e nenhuma checa papel.
- `stores`: índice único por `user_id` (onde `deleted_at is null`), política de UPDATE restrita ao nome; rotação de chave por RPC que gera a chave no servidor.
- Testes em `src/test` para as regras novas; `AGENTS.md` e memória recebem a regra do modo créditos.

## Ideias opcionais

- Modo créditos por loja (algumas no crédito, outras pela plataforma de pagamentos), em vez de só geral.
- Exportar em planilha a contagem mensal de rastreios por loja, para o acerto com a plataforma de pagamentos.
