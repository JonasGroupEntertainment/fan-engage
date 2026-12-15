import { fanLabels, type Catalog } from "./labels.ts";
import { marketName } from "./markets.ts";
import { measureActivity, replayCheck, type Check } from "./activity.ts";
import type { Action, Fan, Member, Receipt, Signal } from "./types.ts";

/** Everything the per-member calculation looks up, built once per report. */
export type Context = Catalog & {
  now: number;
  events: Map<string, Action[]>;
  signals: Map<string, Signal[]>;
  receipts: Map<string, Receipt[]>;
};
/** A reported fan plus the working figures the roll-ups need. */
export type Profiled = {
  fan: Fan;
  place: string | null;
  prev: number;
  check: Check;
};

/** Scores one member: activity windows, purchases, segments and market. */
export function profileFan(m: Member, context: Context): Profiled {
  const { now } = context;
  const id = m.fan_id,
    joined = Date.parse(m.joined_at),
    profile = m.fans;
  const activity = (context.events.get(id) ?? []).filter(
    (e) => Date.parse(e.created_at) >= joined,
  );
  const counts = measureActivity(activity, now);
  const purchases = context.receipts.get(id) ?? [];
  const signals = context.signals.get(id) ?? [];
  const fan: Fan = {
    id,
    joined,
    name: profile.first_name?.trim() || "Member",
    consent: profile.email_opted_in === true && !!profile.email_consent_at,
    days: counts.days,
    prior: counts.prior,
    recent: counts.recent,
    labels: fanLabels(id, counts, purchases, signals, context, now),
    value: purchases.reduce((s, r) => s + r.amount, 0),
    purchases,
  };
  return {
    fan,
    place: marketName(profile),
    prev: counts.prev,
    check: replayCheck(activity, counts, purchases, now),
  };
}
