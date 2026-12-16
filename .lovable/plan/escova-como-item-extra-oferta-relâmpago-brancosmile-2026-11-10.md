# Escova como item extra + oferta relâmpago (BrancoSmile)

## O que muda para o cliente

1. **Fotos sem a escova** — todas as fotos do gel são refeitas removendo só a escova (tubo, cores e fundo iguais). As ofertas passam a ser "1, 2, 3 ou 4 géis", com os mesmos preços (R$ 19,99 / 29,99 / 39,99 / 49,99).
   - Exceções: a foto da mulher usando a escova e a de antes/depois da língua não fazem sentido sem a escova; elas saem da página do gel e passam a ilustrar a escova no item extra.
2. **Fotos da escova** — novas fotos com 1, 2, 3, 4 e 4 escovas (para "+3 escovas"), mesma escova lilás das fotos originais.

## Regras das ofertas (exatamente como pedido)

| Kit escolhido | Item extra (checkout) | Relâmpago se não adicionar | Opção "só 1 escova" |
|---|---|---|---|
| 1 gel | 1 escova R$ 12,99 | 1 escova R$ 9,90 | não aparece |
| 2 géis | 2 escovas R$ 22,99 | 2 escovas R$ 17,99 | R$ 14,99 |
| 3 géis | 3 escovas R$ 32,99 | 3 escovas R$ 26,99 | R$ 14,99 |
| 4 géis | 4 escovas R$ 32,99 | 4 escovas R$ 26,99 | R$ 14,99 |

- Quem marcou o item extra das escovas: **nunca** vê a relâmpago, vai direto ao PIX.
- Quem marcou só 1 escova (R$ 14,99): vê a relâmpago **"+3 escovas por R$ 19,99"**.
- Quem não marcou nada: vê a relâmpago das escovas da tabela acima.
- Item extra e "só 1 escova" são excludentes: marcar um desmarca o outro.
- Recusar a relâmpago gera o PIX normalmente, sem nada a mais.

## Onde as escovas aparecem

Resumo do checkout, tela do PIX, página de obrigado, rastreio, e-mails, painel admin e pedido enviado à UTMify/Meta — sempre com a foto e a quantidade certas de escovas.

## Visual "estilo app"

- Item extra e "só 1 escova" como cartões compactos com foto, preço riscado e botão de marcar.
- Oferta relâmpago em tela cheia fixa (sem rolar o fundo), com tudo cabendo em celulares pequenos (até 320px de largura e 568px de altura), contador, foto, preço e dois botões sempre visíveis.
- Teste com fotos de tela em 4 tamanhos de celular e no computador.

## Detalhes técnicos

- `src/data/product.ts`: novo `BRUSH_BUMPS` por quantidade (`bumpCents`, `flashCents`), `BRUSH_SINGLE` (1499, flash +3 por 1999); `ORDER_BUMPS_ENABLED = true` aqui e em `create-order` (e `create-postsell` continua desligado).
- `create-order`: servidor recalcula o preço das escovas pela quantidade de géis da oferta e pela escolha (`brush_mode: none | bump | bump_flash | single | single_flash`), ignorando qualquer valor vindo do navegador; rejeita combinações inválidas (ex.: relâmpago junto com item extra, "só 1 escova" no kit de 1).
- Salvar a escolha nas colunas de extras já existentes do pedido (sem migração se as colunas atuais servirem; se não, uma coluna `brush_units`). `_shared/shipping-brand.ts` e e-mails passam a listar "N escovas" com a foto `public/email/escova-N.jpg`.
- Reaproveitar `FlashOffer.tsx` e o funil `upsell_events` (impressão/aceite/recusa) com novos estágios para as escovas.
- Testes em `src/test/` para cada linha da tabela, a regra "relâmpago nunca após item extra" e o "+3 por 19,99".
- Validação final: PIX real na Fruitfy para cada cenário (sem escova, item extra, relâmpago, só 1, só 1 + relâmpago) conferindo o valor no código PIX.

## Premissa a confirmar

- No kit de 4 géis, o item extra é **4 escovas** por R$ 32,99 (mesmo preço do de 3, como você escreveu).
