import { formatCpfInput } from "./cpfMask";

/** O que a pessoa digitou na busca: um CPF, um código de rastreio ou nada aproveitável. */
export type TrackQuery =
  | { kind: "cpf"; value: string }
  | { kind: "code"; value: string }
  | { kind: "invalid"; message: string };

const CODE = /^[0-9a-f]{8}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TRACK_QUERY_MAX = 40;

/**
 * Lê a busca do consumidor. Aceita CPF com ou sem pontuação e o código de 8
 * caracteres em qualquer caixa, com espaços ou traços colados por engano.
 * Oito números seguidos são tratados como código: um CPF tem sempre 11.
 */
export function parseTrackQuery(input: string): TrackQuery {
  const raw = String(input ?? "").trim().slice(0, TRACK_QUERY_MAX);
  if (!raw) return { kind: "invalid", message: "Digite o CPF da compra ou o código de rastreio." };
  if (UUID.test(raw)) return { kind: "code", value: raw.slice(0, 8).toUpperCase() };
  const compact = raw.replace(/[\s.\-_#/]/g, "");
  if (CODE.test(compact)) return { kind: "code", value: compact.toUpperCase() };
  if (/^\d+$/.test(compact)) {
    if (compact.length === 11) return { kind: "cpf", value: formatCpfInput(compact) };
    if (compact.length < 11) {
      const missing = 11 - compact.length;
      return { kind: "invalid", message: `O CPF tem 11 números. ${missing === 1 ? "Falta 1 número" : `Faltam ${missing} números`}.` };
    }
    return { kind: "invalid", message: "O CPF tem 11 números. Confira se digitou algum a mais." };
  }
  return { kind: "invalid", message: "O código de rastreio tem 8 letras e números, como A1B2C3D4. Se preferir, use o CPF da compra." };
}

/** Formata enquanto a pessoa digita: CPF ganha pontos e traço, código fica em maiúsculas. */
export function formatTrackInput(input: string): string {
  const value = String(input ?? "").replace(/[^0-9A-Za-z.\- ]/g, "").slice(0, TRACK_QUERY_MAX);
  const digits = value.replace(/[.\- ]/g, "");
  if (/^\d{9,}$/.test(digits)) return formatCpfInput(digits);
  return value.toUpperCase();
}
