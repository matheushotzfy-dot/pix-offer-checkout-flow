# Redesign completo do painel pessoal

## Objetivo
Transformar o painel atual em uma central pessoal de vendas e ambição com estética Dubai futurista, usando **Ônix & Ouro**, tipografia **Sora + Manrope** e navegação lateral. Todas as funções, dados, filtros, integrações e regras atuais serão preservados.

## Experiência escolhida
- Aplicar a composição da direção **Wealth Suite**: menu lateral fixo, topo executivo, indicadores fortes, gráfico principal e área de metas.
- Substituir o verde da referência pela paleta escolhida: ônix, carbono, ouro metálico e dourado claro.
- Evitar aparência de cassino ou excesso ilegível: luxo virá de materiais, luz, profundidade, precisão e movimento controlado.
- Usar os dados reais da operação; não exibir patrimônio, metas ou números fictícios.

## O que será construído

### 1. Estrutura principal e navegação
- Trocar as abas horizontais por uma sidebar expansível com: Dashboard, Vendas, Funil, Comparação, Erros, Conversão por Gateway, Anti-clone, Preços e Integrações.
- Agrupar áreas por operação, análise, segurança e configurações, deixando espaço para novas abas futuras.
- Criar topo executivo com data, status ao vivo, gateway ativo, tema, som, configurações pessoais e saída.
- Em celular, transformar a sidebar em menu lateral recolhível sem esconder controles importantes.

### 2. Início pessoal e foco diário
- Criar um “Comando do Dia” com saudação, mensagem de foco, objetivo principal e progresso diário/mensal.
- Permitir cadastrar, editar, ativar, ordenar e arquivar mensagens pessoais.
- Permitir configurar metas específicas de faturamento, vendas, ticket médio e conversão, com períodos diário, semanal e mensal.
- Mostrar progresso real, projeção, valor restante e sequência de dias em que a meta foi acompanhada.
- Incluir modo foco para destacar somente mensagem, meta principal, receita atual e próximo marco.

### 3. Dinheiro, som e celebrações
- Adicionar sons premium opcionais para nova venda paga, meta atingida e teste manual.
- O som começará desligado e dependerá de ativação explícita, respeitando bloqueios do navegador e preferência salva.
- Criar celebrações visuais discretas em ouro para novas vendas e metas, sem interromper o trabalho.
- Incluir controles independentes de volume, eventos sonoros e redução de efeitos.

### 4. Dashboard vivo
- Reorganizar os indicadores atuais em hierarquia executiva: receita, vendas, ticket, PIX, conversão, lucro estimado e alertas.
- Animar números na entrada e atualização, sem alterar os valores reais.
- Transformar o principal gráfico de receita/vendas em uma visualização viva, com linha desenhada, comparação, tooltip rico e troca de período.
- Adicionar ticker operacional discreto para vendas recentes e marcos do dia.
- Manter todos os blocos analíticos existentes de order bump, Banana & Mel, Kit Cronograma, pós-venda, kits e horários, com apresentação mais clara e progressiva.

### 5. Redesign de todas as áreas
- **Vendas:** filtros compactos, resumo financeiro, tabela premium, estados visuais claros e detalhes do pedido preservados.
- **Funil:** transformar etapas em fluxo visual animado, destacar gargalo principal e manter comparações e recortes atuais.
- **Comparação:** reforçar antes/depois, diferenças e leitura rápida de impacto.
- **Erros:** criar central de incidentes com severidade, status, agrupamento e leitura operacional.
- **Gateways:** mostrar saúde, conversão, falhas e gateway ativo com visual de central tecnológica.
- **Anti-clone:** apresentar proteção, eventos e sinais de risco com hierarquia mais forte.
- **Preços:** destacar experimentos, mix de kits e impacto em ticket/lucro.
- **Integrações:** reorganizar seleção, testes, credenciais e webhooks sem alterar a lógica existente.

### 6. Sistema visual e interação
- Criar tokens exclusivos do painel para superfícies de ônix, ouro, estados positivos, negativos, alerta, bordas, reflexos e sombras.
- Aplicar Sora em títulos/números e Manrope no texto do painel.
- Criar superfícies metálicas escuras, filetes dourados, brilho direcional e textura sutil — sem orbes decorativos.
- Adicionar estados de interação ricos na sidebar, cartões, filtros, tabelas e gráficos.
- Respeitar `prefers-reduced-motion`, contraste, teclado e leitores de tela.

### 7. Persistência segura
- Adicionar armazenamento privado por administrador para perfil, mensagens, metas, preferências sonoras e preferências visuais.
- Proteger os dados pessoais por autenticação e função administrativa; nenhuma configuração ficará pública.
- Incluir permissões explícitas e políticas de acesso nas novas tabelas.
- Manter as configurações operacionais e gateways atuais intactos.

## Detalhes técnicos
- Dividir a tela administrativa atual em shell, sidebar, topo, centro de foco, metas, alertas e componentes visuais reutilizáveis.
- Manter Recharts e as consultas existentes; estilizar e animar os gráficos sem mudar suas fórmulas.
- Usar atualização em tempo real já existente para celebrações e ticker, evitando consultas extras desnecessárias.
- Carregar áreas pesadas sob demanda para não piorar o tempo de abertura.
- Não tocar no site público, checkout, PIX, e-mails, rastreio ou regras de venda neste trabalho.

## Validação
- Conferir todas as nove áreas antes e depois para garantir que nenhum botão, filtro, teste ou ação desapareceu.
- Testar login, troca de tema, navegação, filtros, atualização, gateway, metas, mensagens, som e sessão encerrada.
- Verificar desktop, notebook, tablet e celular; checar ausência de sobreposição e textos cortados.
- Validar carregamento, erros em execução, navegação por teclado e modo de movimento reduzido.

## Entrega
1. Base visual, tokens e shell com sidebar.
2. Comando do Dia, metas, mensagens e preferências pessoais.
3. Dashboard e gráficos vivos.
4. Redesign das oito áreas restantes.
5. Auditoria funcional e visual completa.
