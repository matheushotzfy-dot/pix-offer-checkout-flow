/**
 * UTMify exige datas no formato "YYYY-MM-DD HH:MM:SS" em UTC.
 * Enviar ISO-8601 ("...T...Z") faz a venda entrar sem cair no bucket
 * correto de campanha/dia. Sempre normalizar com esta função.
 */
export function utmifyDate(input?: string | number | Date | null): string {
  const d = input == null ? new Date() : new Date(input);
  if (Number.isNaN(d.getTime())) return utmifyDate(new Date());
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
  );
}
