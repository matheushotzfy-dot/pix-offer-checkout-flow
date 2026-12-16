// Linha do tempo ÚNICA do rastreio — usada pelos e-mails (Edge Functions).
// O arquivo src/lib/trackingTimeline.ts é o espelho exato usado pelo site.
// Regras de realidade logística (corrigidas):
//  - A transportadora coleta apenas em DIA ÚTIL, às 17:00. Nunca a partir das 18:00.
//  - Pagamento após 15:00 (ou fim de semana) → coleta no próximo dia útil.
//  - O tempo de trânsito depende da região de destino (3 a 13 dias úteis),
//    não mais um valor fixo de 7 dias para o Brasil inteiro.

export interface TimelineStep {
  key: string;
  title: string;
  detail: string;
  date: Date;
  kind: "ok" | "alert" | "fail";
}

export const ORIGIN = { city: "Florianópolis", state: "SC" };

/** Coleta da transportadora: dias úteis, 17:00. Corte de postagem às 15:00. */
export const PICKUP_HOUR = 17;
export const PICKUP_CUTOFF_HOUR = 15;
export const BH_START = 9;
export const BH_END = 18;

export const toBrasilia = (d: Date): Date =>
  new Date(d.getTime() - 3 * 3600_000);

export const isBusinessDay = (d: Date) => {
  const w = d.getUTCDay();
  return w !== 0 && w !== 6;
};

export const addBusinessDays = (d: Date, days: number) => {
  const r = new Date(d);
  let added = 0;
  while (added < days) {
    r.setUTCDate(r.getUTCDate() + 1);
    if (isBusinessDay(r)) added++;
  }
  return r;
};

export const nextBusinessDay = (d: Date) => addBusinessDays(d, 1);

export const atHour = (d: Date, h: number, m = 0) => {
  const r = new Date(d);
  r.setUTCHours(h, m, 0, 0);
  return r;
};

export const addHours = (d: Date, h: number) => new Date(d.getTime() + h * 3600 * 1000);

export const clampToBusinessHours = (d: Date): Date => {
  const r = new Date(d);
  while (!isBusinessDay(r)) {
    r.setUTCDate(r.getUTCDate() + 1);
    r.setUTCHours(BH_START, 0, 0, 0);
  }
  const h = r.getUTCHours() + r.getUTCMinutes() / 60;
  if (h < BH_START) r.setUTCHours(BH_START, 0, 0, 0);
  else if (h >= BH_END) {
    r.setUTCDate(r.getUTCDate() + 1);
    r.setUTCHours(BH_START, 0, 0, 0);
    return clampToBusinessHours(r);
  }
  return r;
};

export const businessMsBetween = (start: Date, end: Date): number => {
  if (end <= start) return 0;
  let total = 0;
  const cur = clampToBusinessHours(new Date(start));
  while (cur < end) {
    const dayEnd = atHour(cur, BH_END);
    const segEnd = end < dayEnd ? end : dayEnd;
    if (segEnd > cur) total += segEnd.getTime() - cur.getTime();
    cur.setUTCDate(cur.getUTCDate() + 1);
    cur.setUTCHours(BH_START, 0, 0, 0);
    while (!isBusinessDay(cur)) cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return total;
};

export const addBusinessMs = (start: Date, ms: number): Date => {
  let remaining = ms;
  const cur = clampToBusinessHours(new Date(start));
  while (remaining > 0) {
    const dayEnd = atHour(cur, BH_END);
    const avail = dayEnd.getTime() - cur.getTime();
    if (remaining <= avail) {
      cur.setTime(cur.getTime() + remaining);
      remaining = 0;
    } else {
      remaining -= avail;
      cur.setUTCDate(cur.getUTCDate() + 1);
      cur.setUTCHours(BH_START, 0, 0, 0);
      while (!isBusinessDay(cur)) cur.setUTCDate(cur.getUTCDate() + 1);
    }
  }
  return cur;
};

/** Dias úteis de trânsito (coleta → chegada na cidade destino) por UF. */
export const TRANSIT_BUSINESS_DAYS: Record<string, number> = {
  SC: 3,
  PR: 4, RS: 5,
  SP: 5, RJ: 6, MG: 6, ES: 7,
  MS: 7, GO: 8, DF: 8, MT: 9, TO: 9,
  BA: 9, SE: 10, AL: 10, PE: 10, PB: 11, RN: 11, CE: 11, PI: 12, MA: 12,
  PA: 12, AP: 14, AM: 14, RR: 15, RO: 13, AC: 15,
};

export const transitDaysFor = (state: string) =>
  TRANSIT_BUSINESS_DAYS[(state || "").toUpperCase()] ?? 10;

/** Momento em que a transportadora coleta o pacote (dia útil, 17:00). */
export function pickupAt(paidAt: Date): Date {
  if (isBusinessDay(paidAt) && paidAt.getUTCHours() < PICKUP_CUTOFF_HOUR) {
    return atHour(paidAt, PICKUP_HOUR);
  }
  return atHour(nextBusinessDay(paidAt), PICKUP_HOUR);
}

/** Entrada em separação: processo interno, sempre dentro do horário comercial. */
export function separationAt(paidAt: Date): Date {
  const raw = new Date(paidAt.getTime() + 45 * 60 * 1000);
  return clampToBusinessHours(raw);
}

export interface Milestones {
  paidAt: Date;
  separationAt: Date;
  postedAt: Date;
  arrivalAtCity: Date;
  attempt1Out: Date;
  attempt1Fail: Date;
  attempt2Out: Date;
  attempt2Fail: Date;
  attempt3Out: Date;
  attempt3Fail: Date;
  returnedToBase: Date;
  refundScheduled: Date;
}

export function computeMilestones(paidAtIso: string | Date, state: string): Milestones {
  const paidAt = paidAtIso instanceof Date ? paidAtIso : toBrasilia(new Date(paidAtIso));
  const postedAt = pickupAt(paidAt);
  const arrivalAtCity = atHour(addBusinessDays(postedAt, transitDaysFor(state)), 8, 30);
  const attempt1Out = atHour(nextBusinessDay(arrivalAtCity), 9);
  const attempt1Fail = atHour(attempt1Out, BH_END);
  const attempt2Out = atHour(nextBusinessDay(attempt1Fail), 9);
  const attempt2Fail = atHour(attempt2Out, BH_END);
  const attempt3Out = atHour(nextBusinessDay(attempt2Fail), 9);
  const attempt3Fail = atHour(attempt3Out, BH_END);
  const returnedToBase = atHour(addBusinessDays(attempt3Fail, transitDaysFor(state) >= 10 ? 4 : 2), 11);
  return {
    paidAt,
    separationAt: separationAt(paidAt),
    postedAt,
    arrivalAtCity,
    attempt1Out,
    attempt1Fail,
    attempt2Out,
    attempt2Fail,
    attempt3Out,
    attempt3Fail,
    returnedToBase,
    refundScheduled: attempt3Fail,
  };
}

/** Constrói a linha do tempo completa (mesma ordem e textos do site). */
export function buildTimeline(
  paidAtIso: string | Date,
  city: string,
  state: string,
  hubs: { city: string; state: string }[],
): TimelineStep[] {
  const m = computeMilestones(paidAtIso, state);
  const totalBusinessMs = businessMsBetween(m.postedAt, m.arrivalAtCity);

  const steps: TimelineStep[] = [
    { key: "paid", title: "Pagamento confirmado", detail: `${ORIGIN.city}/${ORIGIN.state} · Centro de Distribuição Express`, date: m.paidAt, kind: "ok" },
    { key: "separation", title: "Pedido em separação", detail: `${ORIGIN.city}/${ORIGIN.state} · Centro de Distribuição — aguardando a coleta da transportadora`, date: m.separationAt, kind: "ok" },
    { key: "posted", title: "Objeto coletado pela transportadora", detail: `${ORIGIN.city}/${ORIGIN.state} · Transportadora Express — coleta feita em dia útil, até as 17h`, date: m.postedAt, kind: "ok" },
  ];

  hubs.forEach((hub, idx) => {
    const frac = (idx + 1) / (hubs.length + 1);
    steps.push({
      key: `hub-${idx}`,
      title: idx === 0 ? "Em trânsito" : "Transferência entre hubs",
      detail: `Chegou no centro de distribuição Express · ${hub.city}/${hub.state}`,
      date: addBusinessMs(m.postedAt, totalBusinessMs * frac),
      kind: "ok",
    });
  });

  steps.push(
    { key: "arrival", title: "Chegou na cidade de destino", detail: `${city}/${state} · Unidade de distribuição local Express`, date: m.arrivalAtCity, kind: "ok" },
    { key: "out1", title: "Saiu para entrega", detail: `${city}/${state} · 1ª tentativa com entregador parceiro`, date: m.attempt1Out, kind: "ok" },
    { key: "fail1", title: "1ª tentativa — destinatário ausente", detail: "Não havia ninguém no endereço. Nova tentativa no próximo dia útil.", date: m.attempt1Fail, kind: "alert" },
    { key: "out2", title: "Saiu para entrega", detail: `${city}/${state} · 2ª tentativa com entregador parceiro`, date: m.attempt2Out, kind: "ok" },
    { key: "fail2", title: "2ª tentativa — destinatário ausente", detail: "Ninguém localizado no endereço. Última tentativa no próximo dia útil.", date: m.attempt2Fail, kind: "alert" },
    { key: "out3", title: "Saiu para entrega", detail: `${city}/${state} · 3ª e última tentativa`, date: m.attempt3Out, kind: "ok" },
    { key: "fail3", title: "3ª tentativa — destinatário ausente", detail: "Sem entrega confirmada após três dias previstos. Solicitação automática de reembolso aguardando processamento.", date: m.attempt3Fail, kind: "fail" },
    { key: "refund", title: "Reembolso previsto", detail: "Após a emissão da solicitação, a equipe devolverá o valor em até 10 dias úteis para a mesma forma de pagamento.", date: m.refundScheduled, kind: "fail" },
  );

  // Garantia de ordem cronológica: nenhum evento pode ter data anterior ao
  // evento que o precede (evita "spoiler" ou histórico fora de ordem).
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].date < steps[i - 1].date) steps[i] = { ...steps[i], date: steps[i - 1].date };
  }

  return steps;
}

export const fmtBR = (d: Date) =>
  `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()} · ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
