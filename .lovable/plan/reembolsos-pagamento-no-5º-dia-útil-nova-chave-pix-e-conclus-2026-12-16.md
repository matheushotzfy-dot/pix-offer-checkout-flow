# Reembolsos: pagamento no 5º dia útil, nova chave PIX e conclusão no 7º

## Como o reembolso vai andar

```text
Reembolso emitido (dia 0)
   |  cliente vê: "Reembolso emitido, pago em até 10 dias úteis"
   |
   |-- equipe clica "Reembolso pago" até o fim do 5º dia útil --> PAGO (fim)
   |
Fim do 5º dia útil sem clique
   |  cliente vê: "Tentativa de reembolso falhou" + campo para a nova chave PIX
   |
Cliente cadastra a chave
   |  cliente vê de novo: "Reembolso emitido, será pago na nova chave PIX em até 10 dias úteis"
   |  painel mostra a chave para a equipe pagar
   |
Fim do 7º dia útil, com chave cadastrada --> PAGO automaticamente (fim)
```

Os dias úteis contam a partir da emissão do reembolso, sem sábados, domingos e feriados nacionais, no horário de Brasília (a mesma contagem que o prazo de 10 dias úteis já usa).

## 1. Botão de reembolso sempre ativo

- No painel: "Emitir reembolso" aparece em qualquer envio, inclusive nos já marcados como entregues. Um envio entregue e depois reembolsado passa a aparecer como "Reembolsado" nas listas e nas contagens.
- Para o cliente: o botão de reembolso fica disponível no rastreio em qualquer etapa, inclusive depois da entrega. Vou conferir cada etapa (em trânsito, tentativas, entregue) e corrigir onde ele sumir.
- Continua valendo uma única trava: um pedido nunca recebe dois reembolsos. Quem já tem reembolso vê a situação dele no lugar do botão.
- O pedido feito pelo cliente continua chegando para vocês aprovarem antes de virar reembolso emitido, como é hoje.

## 2. Página "Reembolsos" no painel

Uma lista única com todos os reembolsos, do mais recente para o mais antigo:

- Código de rastreio (com link e botão de copiar), usuário (seller), cliente, CPF, valor, motivo, data da emissão.
- Etapa, com a data que importa em cada uma:
  - "Pagar até dd/mm" (antes do 5º dia útil)
  - "Tentativa falha, aguardando chave do cliente"
  - "Chave recebida, pagar até dd/mm" (com a chave PIX, o tipo dela e botão de copiar)
  - "Pago por vocês em dd/mm" ou "Pago automaticamente em dd/mm"
- Filtros por etapa e por usuário, busca por código, nome ou CPF, e contadores no topo (a pagar hoje, aguardando chave, chave recebida, pagos).
- Botão "Reembolso pago" em qualquer etapa (com confirmação). Clicar antes do fim do 5º dia útil encerra o caso e o cliente nunca vê a tentativa falha.
- Botão "Ainda não pago" nos casos com chave recebida: segura a conclusão automática daquele reembolso até vocês marcarem como pago. Serve para o dia em que a equipe não conseguir pagar, para o cliente não ver "pago" sem ter recebido.
- As solicitações de clientes que aguardam aprovação continuam no topo da mesma página.

## 3. O que o cliente vê

- Até o fim do 5º dia útil: a tela atual de reembolso emitido, com o prazo de até 10 dias úteis.
- Depois do 5º dia útil sem pagamento marcado: "Tentativa de reembolso falhou. Motivo: o banco ou o recebedor é inválido ou recusou a transação. Cadastre uma nova chave PIX para enviarmos o reembolso do seu pedido. Pedimos desculpas pelo transtorno." Abaixo, o formulário da chave.
- Formulário: tipo da chave (CPF, CNPJ, e-mail, celular ou aleatória), a chave e a confirmação do CPF da compra. Cada tipo é validado antes de salvar.
- Depois de cadastrar: volta a tela de reembolso emitido, com "Seu reembolso será pago na nova chave PIX em até 10 dias úteis" e a chave parcialmente escondida (ex.: ***.456.789-**).
- Quando marcado como pago (por vocês ou automaticamente): "Reembolso efetuado com sucesso".

## 4. Sem troca entre clientes

- A chave fica presa ao pedido exato do código de rastreio; cada pedido tem o seu reembolso e a sua chave, mesmo quando o mesmo CPF tem vários pedidos de sellers diferentes.
- Para cadastrar a chave, a pessoa precisa informar o CPF completo daquela compra; a página pública nunca mostra o CPF nem a chave inteiros.
- A chave só pode ser cadastrada uma vez. Depois disso só vocês conseguem liberar um novo cadastro, pelo painel ("Pedir outra chave").
- O painel mostra o nome e o CPF do cliente ao lado da chave, para a equipe conferir com o nome do recebedor que o banco mostra antes de pagar.
- A chave completa só é visível para administradores.

## 5. Conclusão automática

- No fim do 7º dia útil, o reembolso com chave cadastrada e não segurado vira "Reembolso efetuado com sucesso".
- Sem chave cadastrada nada é concluído sozinho: o cliente continua vendo o pedido de nova chave.
- Se o cliente cadastrar a chave depois do 7º dia útil, a conclusão automática acontece 2 dias úteis depois do cadastro, para a equipe ter tempo de pagar.
- A troca de etapa aparece na hora certa para o cliente e para o painel sem depender de ninguém abrir a página; a gravação do "pago automaticamente" roda uma vez por dia, de madrugada.
- Fica registrado quando cada reembolso foi pago e se foi por vocês ou automático.

## 6. O que não muda

- Linha do tempo do rastreio, estrada, tentativas de entrega e o reembolso automático por ausência (que também entra neste mesmo fluxo de pagamento).
- Nenhum e-mail é enviado ao cliente nessas etapas, porque o envio de e-mails continua desligado; ele acompanha pelo rastreio.

## Conferência

- Testes automáticos: contagem de dias úteis (fim de semana e feriado), cada etapa na data certa, validação de cada tipo de chave, CPF errado recusado, segunda chave recusada, conclusão só com chave, "Ainda não pago" segurando a conclusão.
- Teste real com pedidos fictícios de dois usuários e o mesmo CPF, passando por todas as etapas e conferindo no rastreio e no painel, apagados ao final.

## Detalhes técnicos

- `refund_requests`: novas colunas `first_attempt_due_at`, `auto_complete_at` (preenchidas na criação por um gatilho com uma função SQL de dias úteis que espelha `_shared/refund-deadline.ts`, coberta por teste de igualdade), `pix_key`, `pix_key_type`, `pix_key_submitted_at`, `auto_complete_hold`, `completed_auto`. Etapa derivada por uma função pura em `_shared/refund-stage.ts`, usada pelo site e pelas funções.
- Chave PIX: RPC `submit_refund_pix_key(order_id, cpf, type, key, deadline)` só para `service_role`, com trava no pedido, conferência do CPF, etapa "tentativa falha" e chave ainda vazia; chamada por nova ação `pix_key` em `refund-request`, protegida pela prova assinada de 30 minutos que a consulta já emite. `deadline_at` é recalculado para 10 dias úteis a partir do cadastro.
- `track-order` e a consulta de reembolso devolvem a etapa e a chave mascarada, nunca a chave inteira; `RefundStatus` ganha os estados novos e o formulário.
- `admin_issue_refund` deixa de recusar pedido entregue; `mark_order_delivered` continua recusando pedido com reembolso. `shipmentStatus` e as contagens tratam reembolso emitido como "reembolsado" mesmo com entrega registrada.
- Painel: `RefundsTab` reescrita sobre uma RPC `admin_refunds(p_stage, p_store_id, p_term, p_before, p_limit)` só para administrador; ações `complete` (referência passa a ser opcional), `admin_hold` e `admin_reset_pix_key`, todas registradas em `admin_audit_logs`.
- Conclusão automática: função SQL `settle_due_refunds()` (só `service_role`) marca `completed`, `completed_auto` e o pedido como `refunded`; agendada com `pg_cron` uma vez por dia e também chamada quando o painel de reembolsos carrega.
- Regra do projeto atualizada: a devolução pode ser registrada pelo administrador ou pela conclusão automática do 7º dia útil com chave cadastrada.

## Ideias opcionais

- Avisar o cliente por e-mail em cada etapa, quando o envio de e-mails for ligado.
- Exportar a lista de reembolsos pagos por usuário, para descontar na plataforma de vendas.
