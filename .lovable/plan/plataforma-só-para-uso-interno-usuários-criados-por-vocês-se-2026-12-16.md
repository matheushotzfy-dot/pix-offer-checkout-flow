# Plataforma só para uso interno: usuários criados por vocês, sem créditos

## O que muda

A plataforma passa a ser operada só por vocês, pelo painel administrativo. O seller não cria conta, não entra em painel nenhum e não compra créditos: ele recebe de vocês apenas a documentação e a chave de API dele. A cobrança do rastreio fica fora daqui, no split da plataforma de vendas.

## 1. Aba "Usuários" no painel administrativo

Substitui a aba "Contas".

- Botão "Emitir novo usuário" com os campos: nome do usuário (loja), nome pessoal, e-mail e telefone (opcional).
- Ao salvar, o sistema gera a chave de API e mostra uma tela com a chave, o endereço de envio dos pedidos e o link da documentação, cada um com botão de copiar, mais um botão "Copiar tudo" com o texto pronto para mandar ao seller.
- Um e-mail só pode ter um usuário, e cada usuário tem uma única chave.
- Na lista: nome, nome pessoal, e-mail, telefone, rastreios (hoje, 7 dias, 30 dias, total), entregues, reembolsados, último envio e situação (ativo ou desativado), com busca e ordenação.
- Ao abrir um usuário: dados cadastrais (editáveis), chave de API (ver, copiar, gerar outra com confirmação, porque a antiga para de funcionar na hora), botão desativar/reativar (desativado = a chave para de aceitar pedidos, o histórico continua) e a lista de envios dele.
- Usuário aqui é um cadastro com chave, sem senha e sem login.

## 2. Envios registrados por chave

- Cada pedido que chega fica ligado ao usuário dono da chave usada, com: código de rastreio, data, cliente, cidade/UF, produtos, quantidade, valor e situação.
- Dentro do usuário e na aba "Rastreios" (todos os usuários, com filtro por usuário e por situação e busca por código, nome do cliente, referência do pedido ou CPF).
- Cada linha tem link para abrir o rastreio e botão de copiar o código.
- Contagens calculadas no servidor, para bater com o que vocês descontam no split.

## 3. Marcar como entregue e emitir reembolso

Em cada envio, dois botões, ambos com confirmação:

- "Marcar como entregue": já existe, passa a aparecer também na lista de envios do usuário.
- "Emitir reembolso" (novo): vocês informam o motivo; o pedido passa a cancelado/reembolsado, o rastreio do cliente final mostra o reembolso, e o pedido entra na aba "Reembolsos", onde vocês registram quando a devolução foi paga (com a referência do pagamento).
- Regras: não dá para reembolsar um pedido já marcado como entregue nem entregar um pedido já reembolsado, e um pedido nunca recebe dois reembolsos. Tudo fica registrado com quem fez e quando.
- Nenhum e-mail é enviado ao cliente final por enquanto (o envio de e-mails continua desligado).
- A linha do tempo do rastreio, a estrada, as tentativas de entrega e o reembolso automático por ausência não mudam.

## 4. Fim dos créditos e do painel do seller

- Pedidos entram sempre sem crédito e sem exigir saldo.
- Saem do painel administrativo as abas "Vendas", "Créditos", "Cobrança" e "Suporte" (os chamados eram abertos pelo painel do seller, que deixa de existir).
- Saem do ar a página "Criar conta" e o painel do seller; quem abrir esses endereços vai para a tela de entrar.
- A criação de contas pelo site é fechada de novo: só a conta de administrador entra.
- As rotinas de compra de créditos por PIX passam a recusar chamadas.
- Página inicial e documentação: saem os botões e textos de "criar conta" e de créditos; a documentação passa a dizer que a chave é fornecida por vocês.
- Nada é apagado do banco: saldos, extratos e chamados antigos ficam guardados, só deixam de aparecer.
- A loja que foi criada junto com a conta admin@admin.com vira um usuário comum da lista, para vocês usarem em testes.

## Abas do painel depois da mudança

```text
Visão geral | Usuários | Rastreios | Reembolsos | Webhooks
```

## Ordem do trabalho

1. Banco: cadastro de usuários sem login, chave gerada pelo sistema, reembolso emitido pelo administrador, pedidos sempre sem crédito.
2. Aba Usuários (emitir, editar, chave, desativar) e envios por usuário.
3. Botões de entregue e de reembolso nos envios.
4. Retirada de créditos, do cadastro público e do painel do seller; ajuste da página inicial e da documentação.
5. Conferência: criar um usuário, enviar pedidos com a chave dele, ver as contagens, marcar entregue, emitir reembolso, trocar a chave e desativar, tudo no painel e no rastreio; testes automáticos das regras de entrega e reembolso; verificação de segurança.

## Detalhes técnicos

- `stores`: novas colunas `contact_name`, `contact_email`, `phone`, `created_by`; `user_id` passa a aceitar vazio (alteração que pede a sua aprovação no cartão); índice único em `lower(contact_email)` para cadastros ativos; `deleted_at` segue como "desativado" e `track-ingest` recusa a chave nesse caso (conferir e cobrir com teste).
- RPCs só para administrador (checagem de papel por dentro, registro em `admin_audit_logs`): `admin_create_client`, `admin_update_client`, `admin_rotate_client_api_key`, `admin_set_client_active`, `admin_client_orders(p_store_id, p_status, p_before, p_limit)` paginada. `admin_store_stats` passa a devolver também os reembolsados. A `rotate_store_api_key` do seller é revogada; gravação direta em `stores` por `authenticated` é revogada.
- `admin_issue_refund(p_order_id, p_reason)`: trava o pedido, recusa entregue ou já reembolsado, grava em `refund_requests` e cancela o pedido na mesma transação, como o fluxo atual; `mark_order_delivered` e o reembolso por ausência continuam rejeitando o resultado conflitante. Chamado por uma nova ação `admin_issue` em `refund-request`, que valida o administrador.
- `consume_credit_and_create_order` e `ingest_credit_available` deixam de consultar carteira; `billing_mode` sempre `external`; `CREDIT_MODE_ENABLED` e `admin_set_credit_mode` ficam marcados como obsoletos. `credits-purchase`, `credits-webhook` e `admin-credits` respondem 410.
- Cadastro: `disable_signup` ligado; rotas `/cadastro` e `/app` redirecionam para `/login`; `Dashboard`, abas do seller e `BillingSection` ficam fora das rotas.
- Tabelas de créditos e de suporte permanecem, com comentário de obsoletas.
- `supabase/functions/AGENTS.md` e a memória do projeto atualizados com a nova regra de cobrança e de contas.

## Ideias opcionais

- Exportar planilha mensal com a quantidade de rastreios por usuário, para o acerto do split.
- Cadastrar a conta do sócio como segundo administrador.
- Permitir reembolso também depois da entrega (hoje o plano bloqueia).
