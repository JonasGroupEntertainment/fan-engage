import { isTestCampaign, journey } from "./fan-growth.ts";

export const day = 86400000;
type Profile = {
  first_name: string | null;
  city: string | null;
  home_region: string | null;
  email_opted_in: boolean | null;
  email_consent_at: string | null;
};
export type Member = { fan_id: string; joined_at: string; fans: Profile };
export type Action = { fan_id: string; created_at: string; source: string };
export type Signal = { fan_id: string; target: string };
export type Edition = { offer_id: string; kind: string };
export type Sale = {
  id: string;
  fan_id: string;
  created_at: string;
  cents_spent: number;
  offer_id: string;
  offers: { category: string } | null;
};
export type Payment = {
  id: string;
  fan_id: string;
  created_at: string;
  paid_at: string;
  amount: number;
  refund: number;
  offer_id: string;
};
export type Entry = {
  fan_id: string | null;
  campaign: string;
  channel: string;
  medium: string;
  visited_at: string;
};
export type Inputs = {
  members: Member[];
  events: Action[];
  signals: Signal[];
  editions: Edition[];
  sales: Sale[];
  payments: Payment[];
  visits: Entry[];
};
type Receipt = { when: number; ordered: number; amount: number; kind: string };
export const segments = [
  "Early activity",
  "Rising Superfans",
  "Cooling off",
  "Merchandise",
  "VIP",
  "Repeat buyers",
] as const;
export type Segment = (typeof segments)[number];
function group<T extends { fan_id: string }>(rows: T[]) {
  const result = new Map<string, T[]>();
  for (const r of rows) {
    const batch = result.get(r.fan_id) ?? [];
    batch.push(r);
    result.set(r.fan_id, batch);
  }
  return result;
}
function tier(days: number) {
  return days >= 7
    ? "Superfan"
    : days >= 3
      ? "Regular"
      : days >= 1
        ? "Participant"
        : "Quiet";
}
function product(kind: string) {
  return ["merch", "bundle"].includes(kind)
    ? "Merchandise"
    : kind === "vip" || kind === "experience"
      ? "VIP"
      : null;
}
export function intelligence(input: Inputs, now: number) {
  const start = now - 90 * day;
  const products = new Map(input.editions.map((p) => [p.offer_id, p.kind]));
  const purchased = new Set(
    input.payments.map((p) => p.fan_id + "/" + p.offer_id),
  );
  const evidence = {
    rising: { sample: 0, hits: 0 },
    cooling: { sample: 0, hits: 0 },
  };
  const receipts = new Map<string, Receipt[]>(),
    storeIds = new Set(input.payments.map((p) => p.id));
  function add(fan: string, receipt: Receipt) {
    if (receipt.amount <= 0 || !(receipt.when < now)) return;
    const batch = receipts.get(fan) ?? [];
    batch.push(receipt);
    receipts.set(fan, batch);
  }
  for (const p of input.payments)
    add(p.fan_id, {
      when: Date.parse(p.paid_at),
      ordered: Date.parse(p.created_at),
      amount: p.amount - p.refund,
      kind: products.get(p.offer_id) ?? "",
    });
  for (const p of input.sales) {
    if (storeIds.has(p.id) || products.has(p.offer_id)) continue;
    add(p.fan_id, {
      when: Date.parse(p.created_at),
      ordered: Date.parse(p.created_at),
      amount: p.cents_spent,
      kind: p.offers?.category ?? "",
    });
  }
  const events = group(input.events),
    signals = group(input.signals);
  const markets = new Map<
    string,
    {
      name: string;
      size: number;
      current: number;
      previous: number;
      joins: number;
      intent: number;
    }
  >();
  const cohorts = new Map<
    string,
    { sample: number; buyers: number; cents: number; current: number }
  >();
  const fans = input.members.map((m) => {
    const id = m.fan_id,
      joined = Date.parse(m.joined_at),
      profile = m.fans;
    const activity = (events.get(id) ?? []).filter(
      (e) => Date.parse(e.created_at) >= joined,
    );
    const days = journey(activity, now).days,
      prev = journey(activity, start).days;
    const since = (a: number, b: number) =>
      journey(
        activity.filter((e) => Date.parse(e.created_at) >= now - a * day),
        now - b * day,
      ).days;
    const recent = since(30, 0),
      prior = since(60, 30),
      last14 = since(14, 0);
    const purchases = receipts.get(id) ?? [];
    const value = purchases.reduce((s, r) => s + r.amount, 0);
    // Replay the rule at the prior 30-day boundary without future engagement.
    const priorStage = journey(activity, now - 30 * day).days;
    if (priorStage >= 3 && priorStage < 7 && since(44, 30) > 0) {
      evidence.rising.sample++;
      if (days >= 7) evidence.rising.hits++;
    }
    if (
      !prior &&
      since(90, 60) >= 2 &&
      !purchases.some(
        (p) => p.when >= now - 60 * day && p.when < now - 30 * day,
      )
    ) {
      evidence.cooling.sample++;
      if (!recent && !purchases.some((p) => p.when >= now - 30 * day))
        evidence.cooling.hits++;
    }
    const labels = new Map<Segment, string>();
    if (recent > 0 && days < 3)
      labels.set(
        "Early activity",
        days === 1 ? "First active day in 90" : "Two active days in 90",
      );
    if (days >= 3 && days < 7 && last14)
      labels.set(
        "Rising Superfans",
        days + " active days · " + (7 - days) + " more to seven",
      );
    if (
      !recent &&
      prior >= 2 &&
      !purchases.some((p) => p.when >= now - 30 * day)
    )
      labels.set(
        "Cooling off",
        prior + " days in prior month · none in last 30 days",
      );
    if (purchases.length >= 2)
      labels.set("Repeat buyers", purchases.length + " paid orders");
    for (const r of purchases) {
      const label = product(r.kind);
      if (label) labels.set(label, "Previous purchase");
    }
    for (const s of signals.get(id) ?? []) {
      const kind = products.get(s.target),
        label = product(kind ?? s.target);
      if (!label || purchased.has(id + "/" + s.target)) continue;
      if (kind || !labels.has(label))
        labels.set(label, kind ? "Saved edition" : "Category follow");
    }
    const city = profile.city?.trim().toUpperCase(),
      region = profile.home_region?.trim().toUpperCase();
    if (city && region) {
      const name = city + ", " + region;
      const market = markets.get(name) ?? {
        name,
        size: 0,
        current: 0,
        previous: 0,
        joins: 0,
        intent: 0,
      };
      market.size++;
      if (recent) market.current++;
      if (prior) market.previous++;
      if (joined >= now - 30 * day) market.joins++;
      if (labels.has("Merchandise") || labels.has("VIP")) market.intent++;
      markets.set(name, market);
    }
    function bucket(key: string) {
      const row = cohorts.get(key) ?? {
        sample: 0,
        buyers: 0,
        cents: 0,
        current: 0,
      };
      cohorts.set(key, row);
      return row;
    }
    bucket(tier(days)).current++;
    if (joined <= start) {
      const row = bucket(tier(prev));
      row.sample++;
      const paid = purchases.filter((r) => r.when >= start);
      if (paid.length) row.buyers++;
      row.cents += paid.reduce((s, r) => s + r.amount, 0);
    }
    return {
      id,
      joined,
      name: profile.first_name?.trim() || "Member",
      consent: profile.email_opted_in === true && !!profile.email_consent_at,
      days,
      prior,
      recent,
      labels,
      value,
      purchases,
    };
  });
  const members = new Map(fans.map((f) => [f.id, f]));
  const campaigns = new Map<
    string,
    {
      name: string;
      visits: number;
      joins: number;
      buyers: number;
      cents: number;
      repeat: number;
    }
  >();
  let credited = 0;
  for (const v of input.visits) {
    if (isTestCampaign(v.campaign)) continue;
    const name = [v.channel, v.campaign, v.medium].join(" / ");
    const c = campaigns.get(name) ?? {
      name,
      visits: 0,
      joins: 0,
      buyers: 0,
      cents: 0,
      repeat: 0,
    };
    c.visits++;
    const f = v.fan_id ? members.get(v.fan_id) : null;
    const visit = Date.parse(v.visited_at);
    if (f && visit <= f.joined && f.joined < visit + 7 * day) {
      c.joins++;
      if (f.recent >= 2) c.repeat++;
      const paid = f.purchases.filter((p) => p.ordered >= f.joined);
      if (paid.length) c.buyers++;
      const amount = paid.reduce((s, p) => s + p.amount, 0);
      c.cents += amount;
      credited += amount;
    }
    campaigns.set(name, c);
  }
  const sources = [...campaigns.values()]
    .map((c) => {
      const test = c.visits >= 100 && c.joins >= 20 && c.buyers >= 5;
      return {
        ...c,
        perVisit: c.cents / c.visits,
        test,
        action: test
          ? "Test a small increase"
          : c.visits < 100
            ? "Collect more visits"
            : c.joins < 20
              ? "Test signup copy"
              : c.repeat < 5
                ? "Improve onboarding"
                : "Test an offer",
      };
    })
    .sort(
      (a, b) =>
        Number(b.test) - Number(a.test) ||
        b.perVisit - a.perVisit ||
        b.joins - a.joins,
    );
  const total = fans.reduce((s, f) => s + f.value, 0);
  const groups = [...cohorts].map(([name, c]) => ({
    ...c,
    name,
    benchmark:
      c.sample >= 30 && c.buyers >= 5 ? Math.round(c.cents / c.sample) : null,
  }));
  const emerging = [...markets.values()]
    .filter((m) => m.size >= 5 && m.current >= 5 && m.current > m.previous)
    .sort(
      (a, b) =>
        b.current - b.previous - (a.current - a.previous) ||
        b.intent - a.intent,
    );
  return {
    fans,
    evidence,
    total,
    buyers: fans.filter((f) => f.value > 0).length,
    unattributed: total - credited,
    groups,
    sources,
    emerging,
    located: [...markets.values()].reduce((n, r) => n + r.size, 0),
  };
}
