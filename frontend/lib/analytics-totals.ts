// Pure aggregation for the admin analytics pages. Every function takes the rows of a
// complete read, or null when the read was incomplete, and returns null in that case so
// the page shows "Unavailable" instead of a partial number.

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

export interface UtcDay {
  date: string;
  start: Date;
  end: Date;
}

export interface ArtistPostCount {
  slug: string;
  count: number;
}

export interface ReferrerCount {
  id: string;
  name: string | null;
  count: number;
}

type ReferrerFan = { first_name: string | null };

export interface VerifiedReferralRow {
  referrer_id: string;
  fans: ReferrerFan | ReferrerFan[] | null;
}

const utcDate = (value: Date) => value.toISOString().slice(0, ISO_DATE_LENGTH);

const byCountThenKey = (a: { count: number; key: string }, b: { count: number; key: string }) =>
  b.count - a.count || a.key.localeCompare(b.key);

// A head count is only usable when the request succeeded and returned a count.
export function exactCount(result: { count: number | null; error: unknown }): number | null {
  if (result.error || result.count == null) return null;
  return result.count;
}

// Points issued are the positive ledger entries only. Spends are negative and are not issued points.
export function sumPointsIssued(rows: ReadonlyArray<{ delta: number }> | null): number | null {
  if (!rows) return null;
  return rows.reduce((sum, row) => sum + Math.max(0, row.delta), 0);
}

// The last `dayCount` whole UTC days, oldest first. The final day is today so far.
export function lastUtcDays(now: Date, dayCount: number): UtcDay[] {
  const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: dayCount }, (_, index) => {
    const start = new Date(todayStart - (dayCount - 1 - index) * MS_PER_DAY);
    return { date: utcDate(start), start, end: new Date(start.getTime() + MS_PER_DAY) };
  });
}

// Points earned per UTC day for the given dates, using the same rule as sumPointsIssued.
export function dailyPointsEarned(
  rows: ReadonlyArray<{ delta: number; created_at: string }> | null,
  dates: readonly string[],
): Record<string, number> | null {
  if (!rows) return null;
  const totals = new Map(dates.map((date) => [date, 0]));
  for (const row of rows) {
    const date = utcDate(new Date(row.created_at));
    const current = totals.get(date);
    if (current !== undefined) totals.set(date, current + Math.max(0, row.delta));
  }
  return Object.fromEntries(totals);
}

export function rankPostsByArtist(
  rows: ReadonlyArray<{ artist_slug: string }> | null,
  limit: number,
): ArtistPostCount[] | null {
  if (!rows) return null;
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.artist_slug, (counts.get(row.artist_slug) ?? 0) + 1);
  return [...counts.entries()]
    .map(([slug, count]) => ({ key: slug, count }))
    .sort(byCountThenKey)
    .slice(0, limit)
    .map(({ key, count }) => ({ slug: key, count }));
}

function referrerName(fans: VerifiedReferralRow["fans"]): string | null {
  const fan = Array.isArray(fans) ? fans[0] : fans;
  return fan?.first_name ?? null;
}

export function rankReferrers(
  rows: ReadonlyArray<VerifiedReferralRow> | null,
  limit: number,
): ReferrerCount[] | null {
  if (!rows) return null;
  const referrers = new Map<string, { name: string | null; count: number }>();
  for (const row of rows) {
    const known = referrers.get(row.referrer_id);
    referrers.set(row.referrer_id, {
      name: known?.name ?? referrerName(row.fans),
      count: (known?.count ?? 0) + 1,
    });
  }
  return [...referrers.entries()]
    .map(([id, referrer]) => ({ key: id, ...referrer }))
    .sort(byCountThenKey)
    .slice(0, limit)
    .map(({ key, name, count }) => ({ id: key, name, count }));
}
