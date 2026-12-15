import { journey } from "../fan-growth.ts";
import { day, type Action, type Receipt } from "./types.ts";

type Countable = Pick<Action, "created_at" | "source">;

/** Active days from `from` days ago up to `until` days ago. */
export function activeDays(
  activity: Countable[],
  now: number,
  from: number,
  until: number,
) {
  return journey(
    activity.filter((e) => Date.parse(e.created_at) >= now - from * day),
    now - until * day,
  ).days;
}

/** A fan's active-day counts for the windows the report compares. */
export function measureActivity(activity: Countable[], now: number) {
  return {
    days: journey(activity, now).days,
    prev: journey(activity, now - 90 * day).days,
    recent: activeDays(activity, now, 30, 0),
    prior: activeDays(activity, now, 60, 30),
    last14: activeDays(activity, now, 14, 0),
  };
}
export type Activity = ReturnType<typeof measureActivity>;

/** Null when the fan was outside the rule a month ago, else whether it held. */
export type Check = { rising: boolean | null; cooling: boolean | null };

function risingCheck(activity: Countable[], days: number, now: number) {
  // Replay the rule at the prior 30-day boundary without future engagement.
  const priorStage = journey(activity, now - 30 * day).days;
  const matched =
    priorStage >= 3 && priorStage < 7 && activeDays(activity, now, 44, 30) > 0;
  return matched ? days >= 7 : null;
}

function coolingCheck(
  activity: Countable[],
  counts: Activity,
  purchases: Receipt[],
  now: number,
) {
  const matched =
    !counts.prior &&
    activeDays(activity, now, 90, 60) >= 2 &&
    !purchases.some((p) => p.when >= now - 60 * day && p.when < now - 30 * day);
  if (!matched) return null;
  return !counts.recent && !purchases.some((p) => p.when >= now - 30 * day);
}

/** Tests last month's rising and cooling rules against today's outcome. */
export function replayCheck(
  activity: Countable[],
  counts: Activity,
  purchases: Receipt[],
  now: number,
): Check {
  return {
    rising: risingCheck(activity, counts.days, now),
    cooling: coolingCheck(activity, counts, purchases, now),
  };
}

export function tallyEvidence(checks: Check[]) {
  const count = (rule: keyof Check) => ({
    sample: checks.filter((c) => c[rule] !== null).length,
    hits: checks.filter((c) => c[rule] === true).length,
  });
  return { rising: count("rising"), cooling: count("cooling") };
}
