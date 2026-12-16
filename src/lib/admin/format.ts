export const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const brlCompact = (cents: number) => {
  const v = cents / 100;
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `R$ ${(v / 1_000).toFixed(1)}k`;
  return brl(cents);
};

export const pct = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`;

export const signedPct = (n: number) => {
  if (!isFinite(n) || n === 0) return "0%";
  const s = n > 0 ? "+" : "";
  return `${s}${(n * 100).toFixed(1)}%`;
};

export const brtDateTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
};

export const brtDate = (iso: string) => {
  const s = iso.length === 10 ? `${iso}T12:00:00Z` : iso;
  const d = new Date(s);
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
};

export const brtDateFull = (iso: string) => {
  const s = iso.length === 10 ? `${iso}T12:00:00Z` : iso;
  const d = new Date(s);
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" });
};

export const offerLabel = (o: string) =>
  ({ single: "1 guarda-chuva", duo: "2 guarda-chuvas", trio: "3 guarda-chuvas", mega: "5 guarda-chuvas", kit: "Kit Casa Seca", spray: "Oferta complementar" } as Record<string, string>)[o] || o;

