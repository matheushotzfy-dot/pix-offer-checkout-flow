/**
 * Remetente e respondedor de TODOS os e-mails do site.
 *
 * Um único lugar para trocar de domínio: eram cinco funções com as mesmas
 * duas linhas, e uma delas ficar para trás significava e-mail saindo de um
 * domínio não autenticado — o que joga a mensagem no spam.
 *
 * O endereço precisa ser de um domínio verificado no provedor de envio.
 * guardachuvavip.com é verificado de verdade (SPF/DKIM/DMARC); o domínio
 * antigo estava só "parcialmente verificado" e caía em spam.
 */
/** Marca exibida nos e-mails: a plataforma de rastreio (a loja antiga saiu do ar). */
export const EMAIL_BRAND = "ConX Brasil Express";
export const FROM_EMAIL = `${EMAIL_BRAND} <rastreio@guardachuvavip.com>`;
export const REPLY_TO = "rastreio@guardachuvavip.com";

/**
 * Resend remains disabled. Production dispatch never falls back to it.
 * All automatic messages now use the shared Twilio adapter.
 */
export const RESEND_ENABLED = false;
/** Sole production provider, including automatic jobs and refund notifications. */
export const TWILIO_ENABLED = true;
