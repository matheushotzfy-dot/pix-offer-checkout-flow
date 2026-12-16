# Autenticação do e-mail da Vivenpro

O domínio **guardachuvavip.com** já foi cadastrado no Resend. Para usá-lo como remetente, adicione estes quatro registros na conta onde você administra o domínio, na seção **DNS**.

Não exclua os registros existentes e não altere os servidores DNS do site. Os nomes abaixo são relativos ao domínio; se o serviço exigir o nome completo, acrescente `.guardachuvavip.com`.

| Tipo | Nome | Valor | Prioridade |
|---|---|---|---|
| TXT | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDUkfIbiDz568bLFidGe+YrvEyXKAPqiJ9gFBYRKyv5V5qX4d75E3w/qJ2aqG9vm1VlPE2p3G2+l4kK37Ck8G6jmpWGuSNYlK5vuv5LK9Z/YOpzNlqsI2k7FffVsp4sfLxivtJlm6B17+O6drtvtljStwOYGNjwjP0DDjbdqPGI5wIDAQAB` | — |
| MX | `send` | `feedback-smtp.sa-east-1.amazonses.com` | `10` |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |
| CNAME | `rsend` | `send.forge.rmta.net` | — |

Use TTL automático ou o padrão do serviço. Se algum destes nomes já estiver ocupado, envie uma captura antes de substituir qualquer registro.

Depois de salvar, avise aqui. Vou conferir a autenticação antes de trocar o remetente e fazer um novo teste. Até lá, os envios atuais continuam no domínio antigo; nenhuma mensagem adicional foi enviada nesta verificação.

Autenticação correta reduz riscos, mas não garante que o Gmail coloque todos os e-mails na caixa principal.