/**
 * Pure shaping for the platform analytics screen
 * (`GET /api/dashboard/platform-stats`).
 *
 * The controller runs plain Prisma aggregates; every decision about what a
 * number MEANS lives here, so it can be pinned by a unit test.
 */

export interface GrowthPoint {
  /** Business-day key, `YYYY-MM-DD`. */
  date: string;
  users: number;
  organizations: number;
}

const DAY_MS = 86_400_000;

/** Business-day key in the tenant time zone (`en-CA` renders `YYYY-MM-DD`). */
export function dayKeyInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function countByDay(entries: Date[], timeZone: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const key = dayKeyInZone(entry, timeZone);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Day keys for the last `days` business days, oldest first. */
function recentDayKeys(days: number, now: Date, timeZone: string): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (let offset = 0; offset < days; offset += 1) {
    const key = dayKeyInZone(new Date(now.getTime() - offset * DAY_MS), timeZone);
    // A DST transition can repeat a calendar day; it must still be one bucket.
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys.reverse();
}

/**
 * Daily signups over a fixed window, with zero-filled gaps so a chart never
 * has to guess the axis. Entries outside the window are ignored.
 */
export function buildGrowthSeries(
  userDates: Date[],
  organizationDates: Date[],
  days: number,
  now: Date,
  timeZone: string,
): GrowthPoint[] {
  const users = countByDay(userDates, timeZone);
  const organizations = countByDay(organizationDates, timeZone);

  return recentDayKeys(days, now, timeZone).map((date) => ({
    date,
    users: users.get(date) ?? 0,
    organizations: organizations.get(date) ?? 0,
  }));
}

/** Rounds a USD aggregate the way the rest of the platform reports money. */
export function roundUSD(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}
