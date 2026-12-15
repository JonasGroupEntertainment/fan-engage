import { tier } from "./classify.ts";
import type { Fan } from "./types.ts";

export type Cohort = {
  sample: number;
  buyers: number;
  cents: number;
  current: number;
};
type Row = { prev: number; fan: Pick<Fan, "days" | "joined" | "purchases"> };

const emptyCohort: Cohort = { sample: 0, buyers: 0, cents: 0, current: 0 };

/** Adds a member who was already enrolled when the comparison window began. */
function withHistory(cohort: Cohort, fan: Row["fan"], start: number): Cohort {
  const paid = fan.purchases.filter((r) => r.when >= start);
  return {
    ...cohort,
    sample: cohort.sample + 1,
    buyers: cohort.buyers + (paid.length ? 1 : 0),
    cents: cohort.cents + paid.reduce((s, r) => s + r.amount, 0),
  };
}

/**
 * Members grouped by engagement tier. `current` counts today's tier; the other
 * figures describe members by their tier in the 90 days before `start`.
 */
export function tallyCohorts(rows: Row[], start: number) {
  const cohorts = new Map<string, Cohort>();
  const read = (key: string) => cohorts.get(key) ?? emptyCohort;
  for (const { prev, fan } of rows) {
    const today = tier(fan.days);
    const row = read(today);
    cohorts.set(today, { ...row, current: row.current + 1 });
    if (fan.joined <= start) {
      const before = tier(prev);
      cohorts.set(before, withHistory(read(before), fan, start));
    }
  }
  return cohorts;
}

/** Spend per comparable member, withheld below 30 members or 5 buyers. */
export function benchmarkGroups(cohorts: Map<string, Cohort>) {
  return [...cohorts].map(([name, c]) => ({
    ...c,
    name,
    benchmark:
      c.sample >= 30 && c.buyers >= 5 ? Math.round(c.cents / c.sample) : null,
  }));
}
