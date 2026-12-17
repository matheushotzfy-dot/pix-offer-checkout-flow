# Nova página do consumidor em /consumidor (tema laranja ConX Brasil)

## Objetivo
Refazer a página /consumidor como uma apresentação profissional, pensada só para o cliente final: rastrear a compra por CPF ou código, entender a entrega e pedir reembolso. Visual laranja, caminhão com a marca "ConX Brasil", perfeita no celular.

## O que a pessoa vai ver, de cima para baixo

```text
[ Barra fixa ]  logo ConX Brasil · Como funciona · Dúvidas · [Reembolso] · [Rastrear compra]
[ Abertura ]    título forte + caixa de busca (CPF ou código) + foto do caminhão laranja ConX Brasil
                botões: "Rastrear minha compra" (laranja)  e  "Pedir reembolso" (contorno)
[ Faixa ]       3 garantias: consulta gratuita · sem cadastro · CPF sempre escondido
[ Como funciona ] 3 passos: digite CPF ou código → veja o trajeto no mapa → receba em casa
[ O que aparece no rastreio ] produto com foto, endereço, mapa, linha do tempo, avisos por e-mail
[ Etapas da entrega ] pedido criado → em trânsito → saiu para entrega → entregue / tentativa sem ninguém
[ Reembolso ]   faixa destacada: prazo de até 10 dias úteis, como pedir, botão "Pedir reembolso"
[ Dúvidas ]     perguntas frequentes (não acho meu pedido, não estava em casa, prazo, reembolso, e-mail)
[ Chamada final ] caixa de busca de novo + botão de reembolso
[ Rodapé ]      logo, links Rastrear / Reembolso, e-mail de atendimento
```

No celular: barra inferior fixa com dois botões grandes, "Rastrear" e "Reembolso", sempre à mão.

## Busca que sempre abre certo
- Um único campo aceita CPF (com ou sem pontos) ou o código de 8 caracteres; a página reconhece qual é, formata o CPF enquanto a pessoa digita e avisa na hora se faltar número.
- Código abre direto o endereço do rastreio daquele pedido; CPF vai para o rastreio sem aparecer na barra de endereço (como já é hoje).
- Colar com espaços, letras minúsculas ou traços funciona.
- Se o pedido não for encontrado, a tela de rastreio explica o que fazer e oferece voltar e tentar de novo.
- O botão de reembolso leva à página de reembolso já existente; nada muda nas regras de reembolso.

## Visual
- Tema laranja só nas páginas do cliente: /consumidor, e as cores do rastreio e do reembolso passam para o mesmo laranja para não parecer outro site. O painel da equipe continua azul.
- Nova foto: caminhão laranja e branco com "ConX Brasil" escrito na lateral, em estrada brasileira. A foto azul atual sai.
- Logo "ConX Brasil" em laranja na barra e no rodapé.
- Entradas suaves ao rolar, sem exagero; respeita quem desativa animações.

## O que não muda
- O comportamento do rastreio: trechos, paradas, tentativas, ausência, reembolso e datas ficam idênticos; só as cores mudam.
- A consulta por CPF ou código continua como está, sem confirmação adicional.
- O endereço inicial do site continua sendo a tela de entrar da equipe.
- Nenhum número inventado (sem "milhões de entregas", avaliações ou selos que não existem).

## Conferência antes de entregar
- Abrir em computador e em celulares de 390, 360 e 320 px: nada cortado, botões com tamanho de toque, sem rolagem lateral.
- Testar a busca com CPF formatado, CPF só números, código minúsculo, campo vazio e valor inválido, até abrir o rastreio.
- Testar os botões de reembolso de cada seção.
- Rodar todos os testes existentes e os novos da busca.

## Detalhes técnicos
- Novo escopo de tema `.theme-consumer` em `src/index.css` redefinindo `--primary`, `--ring`, `--accent`, `--terracotta*` e tons suaves em laranja (HSL), claro e escuro; aplicado em `Consumidor`, `Rastreio` e `Reembolso`. Nenhuma cor fixa em componente.
- `src/lib/trackQuery.ts`: função pura que normaliza a entrada e devolve `{ kind: "cpf" | "code" | "invalid", value, message }` (CPF com dígitos verificadores via `validCpf` já existente; código `[A-Z0-9]{8}`), com testes em `src/test/track-query.test.ts`.
- `TrackSearchForm` passa a usar essa função, máscara de CPF, `inputMode`, `enterKeyHint="search"`, fonte de 16 px (sem zoom no iPhone) e mensagens com `role="alert"`.
- Componentes em `src/components/consumer/` (cada um com menos de 150 linhas): `ConsumerHeader`, `ConsumerHero`, `TrustStrip`, `HowItWorks`, `TrackingDetails`, `DeliverySteps`, `RefundBand`, `ConsumerFaq`, `FinalCta`, `ConsumerFooter`, `MobileActionBar`.
- Foto gerada e salva como asset em `src/assets/conx/`; `width`/`height` explícitos, carregamento prioritário só na abertura.
- Título, descrição, canonical e dados estruturados de perguntas frequentes mantidos e atualizados.
- `BrandMark` ganha variante laranja por token, sem duplicar o desenho.
- Atualizar `consumer.test.tsx` para as novas seções e botões.
