# Kit Cronograma Capilar — novo adicional e oferta relâmpago

Objetivo: aumentar o ticket e a conversão com um segundo adicional no checkout (Kit Cronograma 3x500g por R$ 39,99) e, para quem não levar, a mesma oferta por R$ 19,99 logo depois do pagamento — tudo refletido em PIX, e-mails, rastreio e painel.

## O que muda para o cliente

1. **Na tela de dados (abaixo do adicional de R$ 14,99)**
   - Novo bloco do **Kit Cronograma Capilar Profissional Efeito Teia 1,5kg (3 x 500g)** — Reconstrução de Bronze + Banana & Mel + Ouro Marroquino — por **R$ 39,99** (de R$ 99,99).
   - Botão pequeno **"Ver detalhes"** que abre um painel com a foto de cada um dos 3 potes e o que cada um faz (reconstrução, nutrição, hidratação), mais os resultados e diferenciais do texto enviado. Fechar volta ao formulário sem perder nada preenchido.
   - Visual no mesmo estilo do adicional existente (nada de estética nova), só com mais destaque por ser o item de maior valor.

2. **Antes do PIX**: a oferta relâmpago do Banana & Mel por R$ 19,99 continua exatamente como está.

3. **Depois do PIX pago, antes da página de obrigado**
   - Quem **não** levou o kit no formulário vê a oferta relâmpago do **mesmo kit por R$ 19,99** (de R$ 99,99), com contagem regressiva e a lista dos 3 potes.
   - Botão principal: **"Sim, quero — gerar PIX"**, com o código PIX gerado ali mesmo, na mesma remessa e sem frete extra.
   - Botão secundário: **"Não, obrigado — seguir para o rastreio"**, que leva direto à página de obrigado/rastreio.
   - Quem **já** comprou o kit por R$ 39,99 pula essa tela e vai direto para o obrigado.

4. **Fotos**: crio uma nova foto dos 3 potes juntos com fundo bonito (para o card do kit) e uma foto individual de cada pote para o painel "Ver detalhes". Padrão das fotos atuais, sem alterar rótulos.

## Onde mais o kit aparece

- **Tela do PIX e resumo do pedido**: linha "+ Kit Cronograma Capilar (3 x 500g) — R$ 39,99" somada ao total.
- **E-mails** (confirmação, recuperação de PIX, atualização de status/entrega): o kit entra na lista de itens da remessa, com valor correto, e a imagem dos 3 potes.
- **Rastreio**: o kit aparece como item da mesma caixa, tanto quando comprado no formulário quanto quando comprado depois do pagamento; o total da remessa passa a incluí-lo.
- **Painel admin**: o kit entra no acompanhamento de adicionais (impressão, adesão, receita), separando as duas versões (R$ 39,99 no formulário e R$ 19,99 pós-pagamento).

## Detalhes técnicos

- `src/data/product.ts`: nova constante `UPSELL_KIT_CRONOGRAMA` (3999 / de 9999) e ajuste do `POSTSELL_KIT` para o Kit Cronograma (1999 / de 9999), com os 3 itens, descrições e imagens novas.
- Novo componente `src/components/checkout/UpsellKitCronograma.tsx` (card + painel "Ver detalhes"), renderizado em `src/pages/Checkout.tsx` abaixo de `UpsellBottle`; estado `kitCronograma` entra no cálculo do total, no payload de `create-order` e no `logUpsellEvent` (novos stages `kit_impression`/`kit_added`/`kit_removed` + `AddToCart` no CAPI).
- Banco: coluna `upsell_kit boolean not null default false` em `public.orders` (migration), incluída na policy/validação de INSERT e nos selects usados por rastreio, e-mails e métricas.
- `supabase/functions/create-order/index.ts`: valida e soma `upsell_kit` (3999) no total autoritativo, junto de `upsell_bottle` e `upsell_clarinha`.
- `src/pages/PostSell.tsx` + `supabase/functions/create-postsell/index.ts`: textos/preços do Kit Cronograma, botões "Sim, quero — gerar PIX" e "Não, obrigado — seguir para o rastreio"; a função recusa criar o kit filho quando o pai já tem `upsell_kit = true`. `src/pages/Pix.tsx` só encaminha para `/postsell` quando o pai não tem o kit.
- `supabase/functions/_shared/shipping-brand.ts`: rótulos/imagens do kit (`UPSELL_KIT_LABEL`, `kit` apontando para a nova arte em `public/email/kit-cronograma.jpg`); `track-order`, `send-order-email`, `tracking-status-update` e crons passam a listar o kit vindo de `upsell_kit` além do pedido filho pós-venda.
- `src/lib/admin/orderExtras.ts`: `UPSELL_KIT_CENTS = 3999` no cálculo de frete reconstruído, para não quebrar a leitura de frete dos pedidos com kit.
- Imagens geradas em `src/assets/ouro/` (WebP) + versões JPG em `public/email/` para os e-mails.
- Deploy das funções afetadas e verificação de build ao final.
