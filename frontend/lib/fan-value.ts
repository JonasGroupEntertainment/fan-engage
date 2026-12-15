import { tallyEvidence } from "./fan-value/activity.ts";
import { rankSources, tallyCampaigns } from "./fan-value/campaigns.ts";
import { group } from "./fan-value/classify.ts";
import { benchmarkGroups, tallyCohorts } from "./fan-value/cohorts.ts";
import { emergingMarkets, tallyMarkets } from "./fan-value/markets.ts";
import { profileFan, type Context } from "./fan-value/profile.ts";
import { collectReceipts } from "./fan-value/receipts.ts";
import { day, type Inputs } from "./fan-value/types.ts";

export { day, segments } from "./fan-value/types.ts";
export type {
  Action,
  Edition,
  Entry,
  Fan,
  Inputs,
  Member,
  Payment,
  Sale,
  Segment,
  Signal,
} from "./fan-value/types.ts";

/** Lookups shared by every member's calculation. */
function buildContext(input: Inputs, now: number): Context {
  const products = new Map(input.editions.map((p) => [p.offer_id, p.kind]));
  return {
    now,
    products,
    purchased: new Set(input.payments.map((p) => p.fan_id + "/" + p.offer_id)),
    receipts: collectReceipts(input, products, now),
    events: group(input.events),
    signals: group(input.signals),
  };
}

export function intelligence(input: Inputs, now: number) {
  const start = now - 90 * day;
  const context = buildContext(input, now);
  const profiles = input.members.map((m) => profileFan(m, context));
  const fans = profiles.map((p) => p.fan);
  const markets = tallyMarkets(profiles, now);
  const { campaigns, credited } = tallyCampaigns(
    input.visits,
    new Map(fans.map((f) => [f.id, f])),
  );
  const total = fans.reduce((s, f) => s + f.value, 0);
  return {
    fans,
    evidence: tallyEvidence(profiles.map((p) => p.check)),
    total,
    buyers: fans.filter((f) => f.value > 0).length,
    unattributed: total - credited,
    groups: benchmarkGroups(tallyCohorts(profiles, start)),
    sources: rankSources(campaigns),
    emerging: emergingMarkets(markets),
    located: markets.reduce((n, r) => n + r.size, 0),
  };
}
export type Intelligence = ReturnType<typeof intelligence>;
