/** Only the first transit notice belongs here; all other steps stay on the website. */
export function trackingNotificationKey(key: string): string | null {
  return key === "transit" || key === "posted" || /^hub-\d+$/.test(key) ? "transit" : null;
}

export function shouldNotifyTrackingStep(key: string, lastKey?: string | null): boolean {
  const notification = trackingNotificationKey(key);
  return notification !== null && trackingNotificationKey(lastKey ?? "") !== notification;
}

/** Never announce a delivery attempt for a delivered or canceled purchase. */
export function shouldNotifyAbsence(status: string, deliveredAt?: string | null): boolean {
  return status === "paid" && !deliveredAt;
}