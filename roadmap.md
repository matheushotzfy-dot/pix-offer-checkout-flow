# Roadmap

## Avisos essenciais (17/12/2026)
- [x] Limitar avisos a pedido criado, trânsito (um único aviso), ausência sem entrega confirmada e reembolso realmente emitido; rastreio e prazos preservados
- [x] 273 testes aprovados; rotinas de rastreio, ausência e reembolso instaladas; chamadas sem autorização recusadas; nenhum e-mail real enviado nesta revisão
- [ ] Ativar agendamento dos avisos de trânsito, ausência e reembolso — aguarda decisão do dono; não disparar mensagens nesta revisão

## Nova verificação (17/12/2026)
- [x] Verificação básica de segurança sem apontamentos ativos
- [x] Bibliotecas de produção atualizadas; scanner sem vulnerabilidades conhecidas em 53 dependências
- [x] Páginas públicas e 5 abas do painel conferidas em 1280/390/320 px; calendário, formulário e painel sem sessão conferidos
- [x] Preço unitário negativo recusado na entrada dos envios; correção instalada e teste reprodutor preservado
- [x] 267 testes em 44 arquivos aprovados; compilação sem erros; chamadas sem autorização recusadas em track-ingest e emissão administrativa de reembolso
- [ ] Atualização das ferramentas de desenvolvimento (27 alertas na auditoria completa, incluindo Vite/Vitest) — requer avaliar migrações de versão principal; não confundir com as 53 dependências de produção já verificadas
- Decisão do dono (17/12/2026): manter o cadastro da nova chave PIX sem confirmação adicional; equipe confere manualmente o nome do recebedor antes de transferir. Risco de terceiros conhecerem o CPF permanece; não tratado como correção de segurança.
- [ ] Nova verificação profunda — em andamento; aguarda resultado

## Só login, usuários mais completos e teste de carga (16/12/2026, noite)
- [x] Página de apresentação removida; o site abre na tela de entrar com a logo — conferido em 1280, 390 e 320px
- [x] Usuários e "Emitir novo usuário" redesenhados; ficha do usuário com números, produtos mais enviados, envios com foto, chave e requisições — conferido logado com usuário de teste temporário
- [x] Chave de API sem "endereço de envio" (só chave e documentação)
- [x] Calendário de datas personalizadas no resumo — conferido com 10/12 a 16/12
- [x] Teste de carga: 200 envios a 100 por minuto + rajada de 100 de uma vez, 300 de 300 criados e conferidos no rastreio; reenvios não duplicam; dados de teste apagados
- [x] Painel e rastreio do cliente no celular (390 e 320px) sem corte lateral

## Reembolsos: 5º dia útil, nova chave PIX e conclusão no 7º (16/12/2026)
- [x] Etapas do reembolso e contagem de dias úteis — conferido: fim de semana, Natal e Sexta-feira Santa
- [x] Tentativa falha com pedido de nova chave PIX no rastreio — conferido no navegador: CPF errado recusado, chave inválida recusada, chave salva uma única vez, tela volta para reembolso emitido
- [x] Sem troca entre clientes — conferido com dois usuários e o mesmo CPF: cada pedido com a sua chave; prova de um pedido não serve para outro
- [x] Conclusão automática só com chave e sem estar segurada; agendada 1 vez por dia — conferido com datas simuladas
- [x] Página Reembolsos do painel (código de rastreio, etapa, chave, pagar, segurar, pedir outra chave) e reembolso depois da entrega — conferido pelas rotinas e por testes automáticos
- [x] Conferir a página Reembolsos logado — conferido com usuário de teste temporário: reembolso emitido aparece com código e prazo
- [ ] Avisos por e-mail das etapas do reembolso — aguarda ligar o envio de e-mails

## Uso interno: usuários emitidos pelo administrador, sem créditos (16/12/2026)
- [x] Cadastro de usuários pelo painel (nome, nome pessoal, e-mail, telefone opcional) com chave gerada pelo sistema — conferido com usuário de teste: criação, e-mail repetido recusado, troca de chave (a antiga para), desativação (a chave para)
- [x] Envios por usuário com código, quantidade e contagens — conferido com 3 pedidos de teste
- [x] Marcar como entregue e emitir reembolso pelo painel — conferido: entregue não pode ser reembolsado, reembolsado não pode ser entregue; rastreio mostra cada situação
- [x] Créditos, cadastro público e painel do seller fora do ar — conferido: cadastro recusado, rotinas de crédito respondem 410, /cadastro e /app levam à tela de entrar
- [x] Conferir as telas novas do painel logado (Usuários, Rastreios) — conferido com usuário de teste temporário
- [ ] Fila de e-mails interna ainda aponta para o projeto de origem da cópia — inofensiva hoje; corrigir ao ligar os e-mails
- [ ] E-mails de rastreio aos clientes dos sellers — aguarda ligar o Twilio Email
- [ ] Rotinas automáticas (avisos de etapa, tentativas de entrega, reembolso por ausência) — não existem nesta cópia; criar após Twilio e ALERTS_CRON_TOKEN
- [ ] PUBLIC_SITE_URL com o endereço definitivo — aguarda o dono publicar e informar o domínio
- [ ] Publicar o site


## Gateway Flow / Payflows (16/12/2026)
- [x] Integrar geração de PIX, aviso de pagamento conferido na própria Flow, teste de conexão e botão no painel; chaves salvas e aceitas (consulta de saldo HTTP 200)
- [ ] Gerar PIX de teste pela Flow — aguarda a Flow liberar a conta do dono (resposta NO_ACQUIRER_AVAILABLE: "Geração de vendas desativada para esta conta")
- [ ] Publicar o site para o botão Flow aparecer no painel publicado

## Prompt para outro projeto (15/12/2026)
- [x] Levantar as partes atuais de reembolso, rastreio, e-mails e painel e entregar prompt copia-e-cola sem segredos; separar solicitação, cancelamento e devolução, e identificar cronograma como previsão

## Atribuição UTMify (14/12/2026)
- [x] Conferir vendas pagas, parâmetros salvos e respostas recentes da UTMify
- [x] Corrigir preservação de campanhas em URLs parciais e reforçar retentativas nos envios
- [x] Testar navegação em 1280/390px e instalar cinco funções; 183 testes aprovados; novos envios UTMify HTTP 200
- [ ] Publicar preservação de campanhas no navegador — aguarda publicação do dono
- [ ] Comparar compra ausente com campanha esperada — aguarda código de compra do dono
- [x] Conferir e-mails de PIX e confirmações recentes: Twilio recusa chave com 401/70051; consulta sem envio confirma falha de autenticação
- [x] Reavaliar Twilio após pagamento do dono: consulta HTTP 200 e entregas registradas de PIX/compra; reconexão não foi necessária
- [ ] Conferir conclusão da recuperação dos e-mails atrasados — PIX tenta por minuto; confirmações na rotina ativa às HH:07, em lotes de 60; execução manual indisponível sem sessão administrativa

## Gateways (14/12/2026)
- [x] Usar somente códigos nos campos de produto enviados às gateways; cinco testes aprovados
- [x] Instalar geração de PIX com identificação por código
- [x] Conferir Mangofy ativa no lugar da Fruitfy, com credenciais preenchidas

## UF e relâmpago simplificada (12/12/2026)
- [x] Não exigir UF válida nem preenchida para avançar no checkout; preservar preenchimento pelo CEP
- [x] Manter os dois bumps no checkout; oferecer apenas o trio por R$ 19,99 na relâmpago, com aceitar/recusar em um toque; quem marcou o trio segue direto ao PIX
- [x] Testar aceitação, recusa, combinações de kits e telas de celular/computador — 173 testes e 15 fluxos em 1183/390/320px, sem cobrança real
- [ ] Publicar alterações da tela — aguarda publicação do dono

## Confiabilidade da compra (11/12/2026)
- [x] Corrigir telefone com +55, CEP sobrescrevendo endereço, nome do estado por extenso, navegadores restritos e PIX que falhava ou duplicava
- [x] Testar 16 combinações de extras em 320/390/768/1920px, PIX real de teste, QR Code, cópia, reabertura e pagamento confirmado; 165 testes aprovados
- [ ] Publicar o site para os compradores receberem as correções da tela — funções de pagamento já estão no ar

## Nomes e extras no painel (11/12/2026)
- [x] Corrigir nomes das ofertas atuais e identificar os dois kits nas vendas, filtros e resumo, preservando o histórico
- [x] Verificar frete e valores com os dois kits; painel autenticado com vendas reais de trio e quinteto relâmpago, 136 testes aprovados
- [x] Conferir os quatro caminhos da relâmpago: R$ 19,99 / R$ 29,99, somente kits ausentes e PIX direto com ambos marcados; sem gerar cobranças reais

## Confirmação imediata da compra (07/12/2026)
- [x] Priorizar o e-mail com rastreio logo após persistir o pagamento, sem aguardar Meta/UTMify — quatro gateways instalados
- [x] Testar pagamento, eventos não pagos e falhas — 25 testes aprovados; rastreio de compra real aberto com pagamento confirmado; nenhuma nova venda após instalação observada nesta rodada, chegada à caixa de entrada não verificada

## Contato enviado à Fruitfy (05/12/2026)
- [x] Gerar e-mail fictício por nome/pedido em example.com, sem Gmail para não enviar dados a terceiros; preservar e-mail real na loja
- [x] Testar e instalar a alteração nos novos PIX enviados à Fruitfy — sete testes aprovados; função instalada

## Reajuste do extra (05/12/2026)
- [x] Ajustar checkout para R$ 39,99, manter relâmpago R$ 19,99 e preservar pedidos antigos
- [x] Validar testes e checkout; atualizar funções afetadas — 24 testes aprovados e preços conferidos em computador/celular
- [ ] Publicar o novo preço exibido no site — aguarda publicação do dono; cálculo de novos pedidos já atualizado

## Conferência completa dos pedidos e e-mails (05/12/2026)
- [x] Concluir envio geral do status solicitado às 07:17 — 6.977 pedidos elegíveis com envio registrado, nenhum pendente; campanha com corte fixo às 07:17, exclui teste e PIX não pago. Aceitação pela Twilio não comprova chegada à caixa de entrada.
- [x] Aplicar e verificar nas compras antigas o mesmo reembolso e a atualização do rastreio — cinco solicitações por ausência persistidas e avisadas; pedido antigo relido no domínio publicado; nenhum elegível antigo sem solicitação
- [x] Conferir e corrigir aviso ao gerar PIX e lembrete após cinco minutos sem pagamento — tempo da geração, consulta por minuto (5–6 minutos), Twilio e proteção contra repetição
- [x] Conferir confirmação paga, atualizações, entregas, links, fotos e acesso a reembolso — avisos por etapa, entrega confirmada, link seguro e imagem no aviso de reembolso
- [x] Testar regras e fluxos reais controlados — Twilio aceitou geração/recuperação/pagamento/rastreio/entrega; fotos carregadas; Obrigado, mapa e formulário testados; protocolo persistido e bloqueios relidos
- [ ] Publicar o ajuste dos termos de reembolso — aguarda publicação do dono; páginas atuais de reembolso/rastreio já existem no domínio

## Conferência operacional do rastreio (05/12/2026)
- [x] Conferir datas, paradas e três dias úteis de tentativa sem anunciar horário; regras compartilhadas, testadas em 27 UFs e outro fuso
- [x] Registrar entrega confirmada no painel e impedir continuação da jornada — ação real com pedido fictício e leitura no rastreio
- [x] Emitir solicitação automática após o terceiro dia previsto sem entrega marcada; dono devolve o PIX manualmente; inclui pedidos antigos (confirmado às 07:00); rotina horária ativa
- [x] Validar fluxo real e proteção contra duplicidade — emissão fictícia persistida, uma solicitação por pedido, entrega bloqueia emissão; rotina publicada verificada sem enviar e-mails reais
- [x] Incluir paradas regionais no trajeto padrão, sem certificar deslocamentos reais — São José/SC e São José dos Pinhais/PR; mapa carregado e endereço aproximado identificado

## Verificação do outro envio de e-mails (05/12/2026)
- [x] Conferir se Twilio já envia automaticamente todas as mensagens — confirmado que era somente teste
- [x] Ativar Twilio nos e-mails automáticos de compra, rastreio, reembolso e links de confirmação, deixando somente Twilio ativa (confirmação final do dono)
- [x] Validar envio real controlado e respostas de falha sem prometer caixa principal — confirmação/rastreio/reembolso aceitos; confirmação e rastreio DELIVERED; acesso sem autorização recusado; cinco tarefas ativas

## Ajuste de elegibilidade e acesso ao reembolso (05/12/2026)
- [x] Aceitar reembolso a qualquer momento, inclusive após tentativas; bloquear duplicidade quando a devolução por destinatário ausente já foi emitida no rastreio (regra corrigida pelo dono), com validação atômica no servidor
- [x] Recuperar acesso seguro no site sem novo e-mail e preservar links existentes; Twilio também oferece envio de link seguro
- [x] Testar limites de entrega, acesso pelo site/e-mail e cancelamento efetivo — celular/desktop, cancelamento após três tentativas e bloqueio na devolução por ausência; testes fictícios removidos

## Cancelamento e reembolso (05/12/2026)
- [x] Esclarecer dúvida sobre Name do DMARC: `_dmarc` na zona, endereço completo `_dmarc.guardachuvavip.com`, sem `.com.com`
- [x] Criar consulta por CPF/código com produtos e extras de cada compra, sem expor dados pessoais; cancelamento exige chave enviada ao e-mail da compra
- [x] Salvar solicitação, motivo e aceite dos termos com protocolo e proteção contra duplicidade
- [x] Adicionar acesso na home, Obrigado, Rastreio e e-mails com código preenchido
- [x] Validar formulário, persistência e telas em celular e computador; compra fictícia cancelada e concluída pelo painel com conta de teste
- [x] Cancelar pedido ao solicitar, mostrar situação no rastreio e enviar e-mail com itens exatos; Resend aceitou aviso explicitamente identificado como teste
- [x] Criar aba administrativa para acompanhar solicitações e registrar devolução manual com comprovante/referência
- [x] Definir devolução manual — dono fará pelo painel; não afirmar dinheiro devolvido sem confirmação
- [ ] Publicar o site para disponibilizar a página nova nos links dos e-mails — aguarda publicação do dono

## E-mails não podem cair em spam (05/12/2026)
- [x] Conferir autenticação real: fastspress-rastreos.site está "partially_verified" no Resend e sem SPF; guardachuvavip.com está "verified"
- [x] Conferir DNS de guardachuvavip.com: DKIM s1/s2 (Twilio/SendGrid), retorno rsend. (Resend), retorno send. (Amazon SES), DMARC p=none
- [x] Trocar o remetente de produção para rastreio@guardachuvavip.com nos cinco envios (confirmação, rastreio, entrega, recuperação PIX, última chamada) — dono escolheu o endereço; funções publicadas
- [x] Conferir o remetente real dos e-mails deste projeto — confirmação e rastreio de teste entregues e a confirmação real BF6275F8 saiu de rastreio@guardachuvavip.com
- [x] Conferir o tráfego real depois da troca: os 6 pedidos pagos deste site após 05:13 UTC saíram de rastreio@guardachuvavip.com e foram entregues; os do domínio antigo são das outras lojas na mesma conta
- [x] Conferir de quem são os e-mails do domínio antigo que ainda aparecem na conta de envio — "VivenPro" e "Vivinfit" são de outras lojas na mesma conta, não deste projeto
- [ ] Conferir na caixa de entrada do Gmail se o e-mail do endereço novo cai na caixa principal — dono compara
- [ ] Endurecer o DMARC de p=none para p=quarantine depois que os envios estiverem autenticados
- [x] Conferir se as respostas dos clientes precisam chegar a alguém — dono disse que não precisa; nenhuma caixa de entrada será montada no domínio
- [x] Trocar o endereço de atendimento exibido no site para rastreio@guardachuvavip.com — dono escolheu; Checkout, Obrigado e página inicial conferidos na tela

## Twilio Email para testes (05/12/2026)
- [x] Conectar a API Twilio Email com credenciais seguras — conexão criada e ligada ao projeto
- [x] Explicar autenticação: usuário é o API Key SID; senha é o API Key Secret, não o login da Twilio
- [x] Preparar teste de confirmação com os mesmos produtos e links, sem alterar envios pelo Resend
- [x] Mover assunto/HTML/texto do e-mail de confirmação para um módulo compartilhado (Resend e Twilio iguais)
- [x] Autenticar guardachuvavip.com na Twilio — dono autenticou e a API aceitou o remetente
- [x] Enviar o e-mail de teste pela Twilio — aceito e DELIVERED em dylanbooth017@gmail.com
- [ ] Conferir na caixa de entrada se o e-mail da Twilio cai melhor que o do Resend — dono compara os dois
- [x] Confirmar o e-mail de confirmação pelo Resend continua igual depois do módulo compartilhado (reenvio de teste aceito, mesmo código de rastreio)

## E-mails no spam (02/12/2026)
- [x] Conferir remetente e domínio no Resend; DKIM verificado, SPF TXT ausente em consultas públicas
- [x] Corrigir cabeçalhos de descadastro inválidos; 23 testes aprovados e cinco funções publicadas
- [x] Cadastrar guardachuvavip.com no Resend e fornecer os quatro registros de autenticação
- [ ] Trocar remetente para guardachuvavip.com — aguarda dono adicionar registros DNS e verificação do Resend
- [ ] Confirmar autenticação e caixa de entrada no Gmail — aguarda novo teste após DNS

## Troca da oferta extra (27/11/2026)
- [x] Substituir Kit Casa Seca por 3 guarda-chuvas extras (29,99 / relâmpago 19,99), com cores distintas
- [x] Preservar pedidos antigos e atualizar PIX, e-mails, rastreio, Meta e identificação do experimento
- [x] Validar as duas entradas da oferta: PIX 53,97 / 43,97 com 4 unidades e cores corretas; testes automatizados aprovados (sem pagamento real)
- [x] Trocar extras por floral, borboletas e corações confirmados pelo dono; foto criada, 40 testes aprovados e dois PIX gerados com estampas corretas (sem pagamento real)

- [x] Criar identidade visual exclusiva e estrutura responsiva com sidebar
- [x] Adicionar comando do dia, mensagens, metas e preferências pessoais
- [x] Adicionar som opcional e celebrações de venda/meta
- [x] Modernizar dashboard e gráficos com dados reais
- [x] Aplicar linguagem visual às nove áreas sem remover funções
- [x] Validar banco, tipos, carregamento responsivo e interações críticas
- [x] Refinar toda a experiência do painel em celulares de 320–430px

# Migração completa para Clarinha Popozuda

- [x] Incorporar as cinco fotos oficiais enviadas e criar kits fiéis de 1, 2, 3 e 6 unidades
- [x] Reformular site, checkout, PIX, obrigado, pós-venda e rastreio para o novo sérum
- [x] Atualizar paleta, metadados, e-mails, rastreamentos e painel sem mudar fontes/estrutura
- [x] Configurar Fruitfy ativa, VeoPag de contingência e UTMify com credenciais fornecidas
- [x] Validar admin, fluxo de reembolso e caminhão avançando somente por paradas
- [ ] Fruitfy: credenciais enviadas, mas a API oficial responde HTTP 500 em /api/me; PIX de teste depende da correção no provedor

# Tabela de preços t3 (22/09/2026)

- [x] Tabela vigente (t2r-2026-09-23): 1un 32,99 · 2un 49,99 · 3un 59,99 · 6un 89,99 · bump Kit 29,99
- [x] Marcar todo evento do funil com `price_table` para comparar tabelas

# Nova coleção de fotos Clarinha (22/09/2026)

- [x] Otimizar as nove fotos novas para carregamento rápido sem perder legibilidade
- [x] Substituir galeria, benefícios, fórmula, áreas de uso e combos de 1, 2, 3 e 6 frascos
- [x] Atualizar as imagens usadas no rastreio e em todos os e-mails
- [x] Validar carregamento, dimensões, peso e exibição no celular

# Correção de atribuição UTMify (22/09/2026)

- [x] Bloquear macros não substituídas antes de salvar e enviar UTMs
- [x] Preservar atribuição válida quando uma nova URL trouxer macros quebradas
- [x] Aplicar a validação em todos os gateways e fluxos de pós-venda
- [x] Validar dados recentes e publicar as funções afetadas

# BSPay (23/09/2026)

- [x] Integrar BSPay, testar PIX e deixar ativa (Fruitfy/VeoPag como reserva)

# Migração para Gloss Semélle — Reparador de Pontas (09/11/2026)

- [x] Salvar credenciais novas (Fruitfy, Pixel 1121301150675694, CAPI) e ativar Fruitfy
- [x] Corrigir endereço antigo do backend no index.html
- [x] Trocar produto, fotos, kits (19,99/29,99/39,99/49,99), textos e paleta em todo o funil
- [x] Desativar order bumps (sem apagar) atrás de uma chave única
- [x] Atualizar e-mails, rastreio, UTMify, CAPI e painel com o novo produto
- [x] Testar geração de PIX real na Fruitfy (R$ 19,99 e kit 3 + frete OK)
- [ ] Definir domínio publicado em PUBLIC_SITE_URL para links/fotos dos e-mails (aguarda publicação)
- [ ] Escolher o novo produto dos order bumps (aguarda decisão do dono)

# Migração para Toyadent — Pasta de Dente Ultravioleta (09/11/2026)

- [x] Atualizar credenciais Fruitfy (token, loja, produto) e Meta (Pixel 1166402632706148 + CAPI)
- [x] Remover todo resquício do pixel antigo (PageView e demais eventos)
- [x] Trocar produto, fotos, kits (19,99/29,99/39,99/49,99), textos e paleta em todo o funil
- [x] Atualizar checkout, obrigado, rastreio, e-mails, UTMify, CAPI e painel
- [x] Manter order bumps desativados (sem apagar)
- [x] Testar geração de PIX real na Fruitfy (kit 3 + frete = R$ 43,98 OK)
- [x] Informar URL do webhook da Fruitfy ao dono
- [ ] Atualizar segredos herdados do remix (Resend, Stripe, UTMify, VeoPag, token de alertas) — dono recusou o formulário por enquanto
- [ ] Escolher o novo produto dos order bumps (aguarda decisão do dono)

# Migração para Depilador Elétrico 4 em 1 (09/11/2026)

- [x] Salvar credenciais novas da Fruitfy (token, loja, produto) e Meta (Pixel 1316986943848053 + CAPI)
- [x] Remover o pixel antigo de PageView e de todos os eventos (só o novo dispara)
- [x] Trocar produto, fotos, textos e paleta rosé gold em todo o funil
- [x] Ofertas: 1 cabeça R$ 19,99 · 2 cabeças R$ 29,99 · kit completo 4 R$ 39,99, com fotos das cabeças certas
- [x] Atualizar checkout, PIX, obrigado, rastreio, e-mails, UTMify, CAPI e painel
- [x] Manter order bumps desativados (sem apagar)
- [x] Testar PIX real na Fruitfy (kit completo R$ 39,99, 1 cabeça + PAC R$ 23,98, 2 cabeças + PAC R$ 33,98 pela tela)
- [x] Informar URL do webhook da Fruitfy ao dono
- [x] Criar a conta do painel no banco novo
- [ ] Atualizar segredos herdados do remix (Resend, Stripe, UTMify, VeoPag, token de alertas) — aguarda o dono
- [ ] Escolher o novo produto dos order bumps (aguarda decisão do dono)

# Migração para BrancoSmile — Gel + escova lingual (09/11/2026)

- [x] Salvar credenciais novas da Fruitfy (token, loja, produto) e Meta (Pixel 1148479187777662 + CAPI)
- [x] Remover o pixel antigo de PageView e de todos os eventos (só o novo dispara)
- [x] Fotos oficiais + kits de 1, 2, 3 e 4 combos fiéis ao produto
- [x] Ofertas 19,99 / 29,99 / 39,99 / 49,99 (site, servidor, e-mails)
- [x] Trocar textos, paleta e checkout para o novo produto
- [x] Atualizar PIX, obrigado, rastreio, e-mails, UTMify, CAPI e painel
- [x] Manter order bumps desativados (sem apagar)
- [x] Testar PIX real na Fruitfy (3 kits R$ 39,99 e 4 kits + PAC R$ 53,98 pela tela) e informar URL do webhook
- [x] Criar a conta do painel no banco novo
- [ ] Atualizar segredos herdados do remix (Resend, Stripe, UTMify, VeoPag, token de alertas) — aguarda o dono
- [ ] Escolher o novo produto dos order bumps (aguarda decisão do dono)

## Escova como item extra (10/11/2026)
- [x] Fotos do gel sem escova + fotos de 1–4 escovas
- [x] Item extra, "apenas 1 escova" e relâmpagos com preço no servidor
- [x] Escovas no PIX, obrigado, rastreio, e-mails, painel, UTMify e Meta
- [x] Teste de PIX real nos cenários e telas de 320–390px

- [x] Endireitar a foto de 2 géis (como as de 1 e 3)

## Auditoria de conversão (10/11/2026)
- [x] PIX x Fruitfy conferidos: nenhum pagamento perdido
- [x] Registro das ofertas de escova no painel (estava sendo recusado) — corrigido
- [x] Lembretes de PIX (5 em 5 min + última chance diária) e vigia do checkout agendados e protegidos
- [ ] Nova chave do Resend (e-mails de confirmação e lembretes de PIX) — aguarda o dono
- [ ] Novo token da UTMify (vendas não chegam na UTMify) — aguarda o dono

## Marca Viviadent (13/11/2026)
- [x] Trocar BrancoSmile por Viviadent no site, e-mails, painel e no logo dos tubos das 7 fotos

# Migração para Vivenpro — Guarda-chuva Dobrável (14/11/2026)

- [x] Salvar credenciais Fruitfy (token, loja, produto) e Meta (pixel e CAPI removidos em 25/11/2026)
- [x] Remover o pixel antigo do navegador (só o novo dispara)
- [x] Fotos: infográfico só com 5 cores, kits de 1/2/3/5 e foto de cada cor
- [x] Ofertas 1/2/3/5 un. por 19,99 / 29,99 / 39,99 / 49,99 (site, servidor, e-mails)
- [x] Escolha da cor de cada unidade no checkout, salva no pedido
- [ ] Home abre direto no produto (sem foto de cenário no topo) — pedido do dono
- [ ] Textos de PIX, obrigado, rastreio, e-mails, painel e UTMify no novo produto
- [ ] Manter order bumps e escova desativados (sem apagar)
- [ ] Testar PIX real na Fruitfy e informar URL do webhook
- [ ] Criar a conta do painel no banco novo

## Solicitação simplificada de reembolso (05/12/2026 às 07:44)
- [x] Liberar formulário e emissão de solicitação por CPF ou código, sem confirmação extra
- [x] Aprovar no painel antes de cancelar a compra; registrar devolução manual separadamente
- [x] Testar solicitação pública, duplicidade, prazo, entrega preservada e aprovação administrativa — 29 testes passando e fluxo completo verificado com pedidos fictícios removidos

- [x] Confirmar o fluxo reiterado às 07:45: CPF mostra produtos, aceite emite solicitação, dono contata o comprador antes de aprovar

## Contato enviado à Fruitfy (05/12/2026)
- [x] Endereço fixo admin@demo.com em todos os pedidos; e-mail real do comprador só nos avisos da loja

## Visual dos e-mails (05/12/2026)
- [x] Renovar todos os e-mails de produção com identidade Vivenpro, produtos e botões explícitos de rastreio/reembolso
- [x] Conferir 11 variantes em 600/390/320px, validar 104 testes e instalar nove funções sem reenviar campanhas antigas; leitura autenticada e entrega na caixa de entrada não verificadas nesta rodada

## Estampas confirmadas do kit de 5 (11/12/2026)
- [x] Trocar para gatinhos, frutas, arco-íris, estrelas e folhagem; preservar compras anteriores
- [x] Atualizar foto, validar checkout/relâmpago em 867/390px e instalar 20 funções afetadas; 128 testes aprovados, sem gerar pedido real
- [ ] Publicar novas estampas e foto no site — aguarda publicação do dono

## Foto do trio e acompanhamento dos kits (11/12/2026)
- [x] Corrigir foto do trio com cabo mosquetão e capturar os dois kits na relâmpago em 867/390px
- [x] Separar medição dos dois kits no painel: checkout/relâmpago, adesão, ticket, conversão e ganho após taxas; 29 testes e painel autenticado verificados
- Cancelado: calcular lucro real — dono limitou o pedido à correção visual; não solicitar custos
- [ ] Publicar foto do trio e indicadores novos no site — aguarda publicação

## Credenciais da Fruitfy (13/12/2026)
- [x] Salvar o token e o código da loja novos (faltava a primeira letra "a" no código anterior)
- [x] Testar de ponta a ponta: pedido de teste criado e PIX gerado com código e referência do provedor salvos
- [ ] Confirmar no painel da Fruitfy que o webhook da loja nova aponta para fruitfy-webhook — sem isso, pagamento aprovado não confirma a compra
- [ ] Publicar o site — aguarda publicação do dono

## Página do consumidor e revisão geral (17/12/2026)
- [x] Página /consumidor com o caminhão ConX, busca por CPF ou código, etapas, reembolso e dúvidas; conferida em 1280, 390 e 320 px
- [x] Revisão: 263 testes, todas as páginas públicas e as 5 abas do painel logado sem erros; rotinas antigas do vendedor fechadas
- [x] Verificação profunda: 18 de 25 pontos corrigidos (retornos de pagamento da loja antiga desligados, dados fora dos registros)
- [ ] Decidir se o rastreio por CPF deve pedir mais uma confirmação (CEP ou código) — aguarda o dono
- [ ] Publicar o site — aguarda o dono

## Sem lembretes de PIX (17/12/2026)
- [x] Desligar o lembrete de PIX e a "última chamada"; nenhum envio agendado além da conclusão de reembolsos

## Avisos automáticos, usuários e rastreio no celular (17/12/2026 06:08)
- [x] Ativar o envio automático dos avisos de trânsito, ausência e reembolso — duas rotinas de hora em hora; simulação sem envio devolveu 0 pedidos pendentes
- [x] Melhorar a parte de usuários do painel — lista com resumo e filtro por situação; ficha com envios primeiro e aba Resumo; conferida em 1280, 390 e 320 px
- [x] Conferir o rastreio no celular (390, 360 e 320 px) com pedidos simulados: novo, trânsito, ausência, entregue, reembolso, não encontrado e mapa fora do ar; corrigidos zoom do campo no iPhone, mapa sem limite de espera e nome da transportadora
- [ ] Conferir em um aparelho real (iPhone/Android) — a conferência foi em navegador simulado

- [x] Nova página /consumidor profissional (azul, por decisão do dono em 17/12): busca por CPF ou código, botão de reembolso, barra fixa no celular.

- [x] /consumidor com mais cara de transportadora (pedido do dono em 17/12): abertura com a foto do caminhão em tela cheia, faixa de serviços, fotos de operação.

## VPS e migração do backend (17/12/2026 06:55)
- [x] Site pronto para a VPS: fotos em public/conx, `bun run build:vps`, deploy/nginx.conf.example e deploy/README.md
- [x] Export da estrutura do banco em supabase/export/schema.sql (27 tabelas, 64 funções, 59 policies, 9 triggers); rodado 2x num Postgres 15 vazio
- [ ] Segredo PUBLIC_SITE_URL = https://conxrastreiosbrasil.com — aguarda o dono (Project Settings → Secrets)
