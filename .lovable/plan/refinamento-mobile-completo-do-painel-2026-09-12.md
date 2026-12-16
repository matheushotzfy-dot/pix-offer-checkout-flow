# Refinamento mobile completo do painel

## Objetivo
Fazer o painel funcionar com clareza e conforto em celulares de 320–430px, preservando todas as funções, dados e a identidade Ônix & Ouro.

## O que será ajustado
- Compactar topo, espaçamentos, títulos e o Comando do Dia para mostrar conteúdo útil mais cedo.
- Melhorar o menu lateral móvel, áreas de toque, fechamento após navegação e uso seguro com recortes do aparelho.
- Reorganizar filtros, indicadores, cartões e ações para uma coluna quando duas colunas apertarem conteúdo.
- Adaptar tabelas e comparações densas para rolagem horizontal sinalizada ou leitura em blocos móveis, sem esconder dados.
- Corrigir gráficos, legendas, seletores de período, datas, textos longos e detalhes de erros para evitar cortes e sobreposições.
- Ajustar a janela de metas e mensagens para teclado móvel, altura útil e botões sempre acessíveis.
- Manter desktop e tablet intactos, usando regras específicas para telas pequenas.

## Detalhes técnicos
- Aplicar classes responsivas reutilizáveis no painel e alterações pontuais nos componentes com estruturas rígidas.
- Usar larguras mínimas controladas nas visualizações analíticas que realmente precisam de rolagem.
- Garantir alvos de toque de pelo menos 44px, áreas roláveis com inércia e respeito ao `safe-area`.
- Preservar consultas, fórmulas, integrações, autenticação e regras comerciais.

## Validação
- Testar o painel autenticado em 320px, 375px e 430px.
- Percorrer as nove áreas e abrir configurações, filtros e detalhes de vendas/erros.
- Verificar ausência de rolagem lateral acidental na página, conteúdo cortado e controles sobrepostos.
- Confirmar compilação e ausência de erros em execução.
