# Rastreamento Meta 100% (Pixel + CAPI avançado)

Objetivo: fechar todos os furos do rastreamento, elevar a qualidade de correspondência (EMQ) e garantir que compras de teste nunca sujem a UTMify.

## O que está quebrado hoje (verificado nos dados e no código)

1. **Compra não existe no navegador.** O evento de compra sai só pelo servidor. O Meta prefere receber os dois lados (navegador + servidor) com o mesmo identificador; hoje ele recebe metade do sinal.
2. **Início de checkout também só no servidor**, sem par no navegador.
3. **A oferta pós-PIX (kit depois do pagamento) não dispara nenhum evento** para o Meta — nem visualização, nem adição, nem compra do pedido filho.
4. **Identificador do visitante não bate entre navegador e servidor.** No navegador usamos um id próprio; nos eventos de servidor usamos o número do pedido. O Meta não consegue costurar a mesma pessoa ao longo do funil.
5. **Evento perdido quando a internet oscila.** Se a chamada falha (4G ruim, aba fechada), o evento simplesmente some — sem fila nem nova tentativa.
6. **Anti-duplicação frágil:** vale só enquanto a página está aberta; um refresh reenvia o mesmo evento.
7. **Clique de anúncio (fbclid) capturado de forma imprecisa** e perdido em navegadores internos do Instagram/Facebook que bloqueiam cookies.
8. **Não há modo de teste:** uma compra de teste vira venda real na UTMify e no Meta.

## O que será feito

### 1. Cobertura completa do funil
- Compra espelhada no navegador na página de obrigado, com o mesmo identificador do evento do servidor (o Meta conta uma vez só).
- Início de checkout espelhado na página do PIX, também com identificador compartilhado.
- Oferta pós-PIX ganha visualização, adição ao carrinho e compra do pedido filho.
- Revisão dos eventos já existentes (visualização de produto, escolha de combo, bumps) para padronizar valor, itens e quantidade.

### 2. Qualidade de correspondência (EMQ)
- Novo campo no pedido guardando o id do visitante; todos os eventos de servidor passam a mandar o mesmo conjunto de identificadores do navegador.
- Captura do clique de anúncio com o horário real do clique e persistência em três camadas (cookie + dois armazenamentos), sobrevivendo aos navegadores internos de Instagram/Facebook.
- Preenchimento dos dados do cliente em todos os eventos assim que ele digita, inclusive nas páginas seguintes.

### 3. Entrega garantida
- Fila local de eventos: se a chamada falhar, o evento fica salvo e é reenviado na próxima navegação.
- Envio em segundo plano ao sair da página, para não perder quem fecha o site.
- Anti-duplicação persistente por sessão (refresh não reenvia).

### 4. Modo teste
- Pedido marcado como teste (por link com `?test=1` ou e-mail de teste conhecido) não vai para a UTMify em nenhuma etapa, e vai ao Meta apenas como evento de teste.
- Fica registrado no painel para você distinguir os pedidos.

### 5. Conferência no painel
- Bloco de saúde do rastreamento: eventos enviados por tipo nas últimas 24h, falhas, e pedidos pagos sem evento de compra — para você ver de relance se algo parou.

## Detalhes técnicos

- `src/lib/pixel.ts`: fila com reenvio, `navigator.sendBeacon` no `pagehide`, dedupe em `sessionStorage`, espelho no `fbq` para `Purchase` e `InitiateCheckout`.
- `src/lib/identity.ts`: `fbc` a partir do `fbclid` com timestamp do clique, persistência tripla, merge de identidade.
- Nova coluna `orders.visitor_id` e `orders.is_test` (migração com GRANT/RLS mantidos).
- `create-order`, `generate-pix`, webhooks (`fruitfy`, `veopag`, `venopag`, `hotzfy`), `create-postsell`: propagar `visitor_id`/`external_id` unificado e respeitar `is_test`.
- Novo `supabase/functions/_shared/test-order.ts` consultado antes de qualquer envio à UTMify.
- `meta-capi`: `test_event_code` por evento quando o pedido é de teste.
- Consulta de saúde exposta na aba de erros/dashboard do painel.

Nada do checkout, preços, e-mails ou rastreio de entrega muda.
