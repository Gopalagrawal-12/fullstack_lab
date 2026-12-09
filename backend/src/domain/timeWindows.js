/**
 * Pure Asia/Kolkata (IST = UTC+05:30, fixed offset without DST) date windowing (D9).
 */

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

export function getDayKeyIST(epochMs) {
  const d = new Date(epochMs + IST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDayStartUTC(epochMs) {
  const istMs = epochMs + IST_OFFSET_MS;
  const istMidnight = Math.floor(istMs / DAY_MS) * DAY_MS;
  return new Date(istMidnight - IST_OFFSET_MS);
}

/**
 * Monday 00:00:00.000 IST converted back to UTC Date.
 */
export function getWeekStartUTC(epochMs) {
  const d = new Date(epochMs + IST_OFFSET_MS);
  const utcDay = d.getUTCDay(); // 0=Sun..6=Sat
  const daysSinceMonday = (utcDay + 6) % 7;
  const todayIstStart = Math.floor((epochMs + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  return new Date(todayIstStart - daysSinceMonday * DAY_MS - IST_OFFSET_MS);
}

export function getPeriodStartUTC(period, nowMs) {
  if (period === 'daily') return getDayStartUTC(nowMs);
  if (period === 'weekly') return getWeekStartUTC(nowMs);
  return null;
}
