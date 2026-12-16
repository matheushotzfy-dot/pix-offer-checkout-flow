import { REFUND_BUSINESS_DAYS } from "./refund-rules.ts";
/** National fixed holidays and Good Friday, in Brazilian local time. */
function isHoliday(date: Date): boolean {
  const monthDay = `${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
  if (["1-1", "4-21", "5-1", "9-7", "10-12", "11-2", "11-15", "11-20", "12-25"].includes(monthDay)) return true;
  const year = date.getUTCFullYear();
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const friday = new Date(Date.UTC(year, month - 1, day - 2));
  return friday.getUTCMonth() === date.getUTCMonth() && friday.getUTCDate() === date.getUTCDate();
}
export function refundDeadline(now: Date): string {
  const local = new Date(now.getTime() - 3 * 3600000);
  let count = 0;
  while (count < REFUND_BUSINESS_DAYS) {
    local.setUTCDate(local.getUTCDate() + 1);
    if (![0, 6].includes(local.getUTCDay()) && !isHoliday(local)) count++;
  }
  return new Date(local.getTime() + 3 * 3600000).toISOString();
}