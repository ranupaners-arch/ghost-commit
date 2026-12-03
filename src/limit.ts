/** Daily story budget per GitHub App installation (in memory, resets at 00:00 UTC). */
const DEFAULT_DAILY_LIMIT = 30;
const counts = new Map<number, { day: string; used: number }>();

function dailyLimit(): number {
  const n = Number(process.env.DAILY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_LIMIT;
}

/** Consume one unit of the installation's budget. Returns false when the day's budget is spent. */
export function tryConsume(installationId: number, now = new Date()): boolean {
  const day = now.toISOString().slice(0, 10);
  const entry = counts.get(installationId);
  if (!entry || entry.day !== day) {
    counts.set(installationId, { day, used: 1 });
    return true;
  }
  if (entry.used >= dailyLimit()) return false;
  entry.used += 1;
  return true;
}
