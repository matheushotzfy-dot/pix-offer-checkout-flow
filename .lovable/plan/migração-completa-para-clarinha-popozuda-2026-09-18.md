# Migração completa para Clarinha Popozuda

## Objetivo
Transformar toda a operação para o **Sérum Corporal Clarinha Popozuda 30 ml**, mantendo a estrutura e as fontes atuais, mas alinhando cores, conteúdo, imagens, checkout e comunicações ao novo produto.

## Experiência e conteúdo
- Atualizar home, checkout, PIX, pós-venda, obrigado e rastreio com nome, fórmula, benefícios, modo de uso e precauções fornecidos.
- Usar linguagem cosmética responsável: “auxilia”, “contribui” e “aparência mais uniforme”, evitando promessas médicas ou garantias de resultado.
- Preservar os preços atuais: 1 por R$ 32,99; 2 por R$ 49,99; 3 por R$ 59,99; 6 por R$ 89,99.
- Manter os order bumps atuais por enquanto, apenas corrigindo sua apresentação e coerência no pedido.
- Trocar a paleta dourada/preta atual por uma combinação vinho profundo, creme rosado e dourado inspirada no produto, sem mudar fontes ou estrutura geral.

## Imagens
- Incorporar as cinco fotos oficiais enviadas.
- Isolar o frasco e a caixa oficiais sem redesenhar rótulo, formato ou proporções.
- Criar exatamente quatro imagens comerciais: 1, 2, 3 e 6 unidades, com fundo elegante compatível e quantidades visualmente corretas.
- Atualizar imagens do site, checkout, PIX, obrigado, rastreio e e-mails.

## Operação e integrações
- Configurar as credenciais fornecidas para Fruitfy, VeoPag e UTMify no armazenamento seguro e manter a Fruitfy como principal.
- Corrigir a leitura do retorno PIX da VeoPag e validar autenticação sem cobrança.
- Confirmar Fruitfy com teste de autenticação e depois gerar um PIX de teste marcado para não contaminar UTMify nem campanhas.
- Revisar payloads de produto, Meta e UTMify; manter datas UTMify em `YYYY-MM-DD HH:MM:SS` UTC em todos os caminhos, inclusive reembolso.
- Atualizar todos os e-mails transacionais, remetentes, títulos, imagens, links e textos para Clarinha Popozuda.
- Atualizar o domínio público usado por e-mails e rastreio para `clarinfitbrasil.com`.
- Manter e verificar o acesso do painel com `admin@admin.com` e a senha informada, sem expor credenciais no frontend.

## Rastreio e qualidade
- Garantir que o caminhão salte apenas entre origem, hubs concluídos e destino; nunca avance continuamente entre paradas.
- Conferir a linha do tempo completa, incluindo três tentativas, retorno e mensagem de reembolso.
- Validar telas em celular e desktop, fluxo de compra, PIX, cópia do código, e-mails, rastreio e painel.
- Executar testes automatizados, inspeção visual e auditoria de segurança das funções alteradas.

## Entrega
- Informar a URL exata do webhook Fruitfy para cadastro.
- Entregar os dois códigos PIX copia e cola de teste, identificados por Fruitfy e VeoPag, somente após confirmação de que ambos foram gerados corretamente.
- Listar qualquer item que dependa de ação externa, como cadastro manual do webhook na Fruitfy ou substituição da chave do Resend.
