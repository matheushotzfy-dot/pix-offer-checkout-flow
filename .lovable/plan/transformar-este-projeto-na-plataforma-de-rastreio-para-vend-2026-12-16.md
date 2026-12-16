# Transformar este projeto na plataforma de rastreio para vendedores

## Objetivo
Este projeto deixa de ser a loja de guarda-chuva e passa a ser o serviço de rastreio vendido a outras lojas. O visual, o cadastro, o painel da loja, o painel administrativo e a documentação vêm do PAINEL RASTREIO. O rastreio que já funciona aqui continua sendo o único rastreio, sem mudança de comportamento.

## O que não muda
- Linha do tempo, trechos de estrada, paradas regionais e datas do rastreio.
- Tentativas de entrega, cancelamento por ausência e prazos de reembolso.
- Confirmação de entrega: só você, no painel administrativo.
- Reembolso: só você aprova e registra a devolução, no painel administrativo.
- Pedidos antigos de guarda-chuva: continuam rastreáveis com as mesmas fotos e nomes.

## O que muda para quem acessa
1. Página inicial: vira a página de vendas do rastreio (trazida do PAINEL RASTREIO).
2. Loja de guarda-chuva sai do ar: página do produto, checkout, PIX, oferta relâmpago e página de obrigado deixam de abrir. Links de PIX ainda não pagos param de funcionar.
3. Cadastro e login para vendedores, com e-mail e senha.
4. Painel da loja com: resumo, pedidos enviados, chave de integração, registro das chamadas recebidas, créditos e suporte.
5. Créditos por PIX: a loja compra um pacote e cada pedido recebido consome um crédito. Sem crédito, o pedido é recusado com aviso claro.
6. Documentação de integração: passo a passo para o vendedor ligar o checkout dele, lista dos campos, exemplos prontos, respostas de erro e botão de envio de teste.
7. Página de rastreio: mesma tela e mesmo comportamento. A única diferença é a origem do nome e da foto: pedidos de vendedores mostram o nome, a foto e a quantidade enviados pela loja; pedidos antigos seguem como hoje.
8. Painel administrativo: mantém confirmação de entrega, reembolsos e saúde do rastreio daqui, e ganha lojas, créditos, compras de crédito e suporte do PAINEL RASTREIO. As telas de venda da loja antiga (funil, preços, gateways, anti-clone) saem do menu.

## Como o pedido do vendedor chega
```text
checkout do vendedor --(pedido + chave da loja)--> recebimento
   -> valida campos -> debita 1 crédito -> grava o pedido
   -> devolve código e link de rastreio
   -> rastreio atual (estrada, entrega, reembolso) segue sozinho
```
Dados que o vendedor envia: número do pedido dele, cliente (nome, CPF, e-mail, telefone), endereço completo e um ou mais produtos, cada um com nome, foto, quantidade e valor. Reenvio do mesmo número de pedido não cobra duas vezes.

## Ordem de construção
1. Base: lojas, chaves, carteira de créditos, extrato, compras de crédito, registro de chamadas e suporte; ligação de cada pedido à sua loja; pedidos antigos atribuídos a uma loja interna "Vivenpro".
2. Recebimento de pedidos dos vendedores, com teste automatizado das regras (campos obrigatórios, crédito consumido uma única vez, reenvio sem dupla cobrança, uma loja nunca vê pedido de outra).
3. Rastreio lendo nome e foto do pedido quando vier de vendedor; conferência de que um pedido antigo e um novo mostram a mesma linha do tempo de antes.
4. Visual e páginas: página de vendas, login, painel da loja, documentação.
5. Painel administrativo unificado.
6. Compra de créditos por PIX.
7. E-mails de rastreio com o nome da loja do vendedor no lugar de "Vivenpro".
8. Retirada da loja antiga do ar e limpeza do menu.

## Pendências que dependem de você
- As 12 credenciais da cópia e a ligação do Twilio Email ainda não foram feitas. Sem elas não há e-mail de rastreio nem PIX de créditos; o restante pode ser construído e testado antes.
- Preço e tamanho dos pacotes de crédito: uso os mesmos do PAINEL RASTREIO até você informar outros.
- Nome e marca da plataforma: uso os do PAINEL RASTREIO.

## Detalhes técnicos
- Pedidos de vendedores entram na tabela `orders` existente (novas colunas anuláveis: `store_id`, `external_reference`, `items` jsonb, `tracking_started_at`), já com status pago. Assim `track-order`, `tracking-status-update`, `delivery-simulation-cron`, `refund-request`, RPCs de entrega e de reembolso continuam valendo sem cópia de lógica. Nenhuma tabela `shipments` separada.
- `_shared/tracking-timeline.ts` e `_shared/logistics-hubs.ts` não são editados. O início da linha do tempo para pedidos de vendedor usa `tracking_started_at`; pedidos antigos mantêm a regra atual.
- Novas tabelas com RLS: `stores`, `credit_wallets`, `credit_transactions`, `credit_purchases`, `webhook_logs`, `support_tickets`, `support_messages`. Dono lê só o que é da própria loja; admin via `has_role`. Débito de crédito e criação do pedido numa única RPC com trava, idempotente por `(store_id, external_reference)`.
- Novas funções: `track-ingest` (chave por `X-Api-Key`, validação Zod), `credits-purchase`, `admin-credits`, `test-webhook`. Compra de crédito só é creditada após reconsulta ao gateway, nunca pelo corpo do webhook.
- Pedidos com `store_id` de vendedor ficam fora de Meta CAPI, UTMify, lembretes de PIX e métricas de venda.
- E-mails: `_shared/order-email-content.ts` e os de rastreio recebem nome da loja e itens do pedido; remetente e Twilio inalterados.
- Rotas: `/` página de vendas, `/auth`, `/app` painel da loja, `/docs`, `/paineladmin` (com `/painel` redirecionando), `/rastreio` e `/reembolso` inalterados. Rotas de checkout removidas; `create-order`, `generate-pix` e `create-postsell` passam a recusar novos pedidos, código preservado.
- Tokens de cor e fontes passam a ser os do PAINEL RASTREIO em `index.css`/`tailwind.config.ts`; `Rastreio.tsx` é conferido visualmente após a troca.
- `AGENTS.md` e a memória do projeto são atualizados com a nova natureza do projeto.

## Ideias opcionais
- Vendedor acompanhar pedidos de reembolso dos clientes dele, só leitura.
- Vários usuários por loja.
