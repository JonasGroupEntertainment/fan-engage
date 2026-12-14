import { test } from "node:test";
import assert from "node:assert/strict";
import { day, intelligence, type Inputs } from "./fan-value.ts";
const now = Date.parse("2026-12-14T14:00:00Z");
const ago = (d: number) => new Date(now - day * d).toISOString();
function input(n = 1): Inputs {
  return {
    members: Array.from({ length: n }, (_, i) => ({
      fan_id: String(i),
      joined_at: ago(190),
      fans: {
        first_name: "Fan",
        city: " Nashville ",
        home_region: "tn",
        email_opted_in: true,
        email_consent_at: null,
      },
    })),
    events: [],
    payments: [],
    sales: [],
    editions: [],
    signals: [],
    visits: [],
  };
}
const payment = {
  id: "order",
  fan_id: "0",
  created_at: ago(10),
  paid_at: ago(9),
  offer_id: "merch-id",
  amount: 2000,
  refund: 200,
};
const sale = {
  id: "order",
  fan_id: "0",
  created_at: ago(10),
  offer_id: "merch-id",
  cents_spent: 2000,
  offers: { category: "merch" },
};
const visit = {
  fan_id: "0",
  visited_at: ago(191),
  campaign: "show",
  channel: "concert",
  medium: "qr",
};
const event = (d: number, id = "0") => ({
  fan_id: id,
  created_at: ago(d),
  source: "daily_checkin",
});
test("duplicate dates, bonuses, future actions and opt-in without a consent date", () => {
  const d = input();
  d.events = [
    event(1),
    event(1),
    event(2),
    event(-1),
    { ...event(4), source: "badge" },
  ];
  assert.deepEqual(
    [...intelligence(d, now).fans[0].labels.keys()],
    ["Early activity"],
  );
  d.events.push({ ...event(3), source: "fan_vote" });
  const f = intelligence(d, now).fans[0];
  assert.equal(f.days, 3);
  assert.equal(f.consent, false);
  assert.ok(f.labels.has("Rising Superfans"));
  d.events.push(...[4, 5, 6, 7].map((n) => event(n)));
  assert.equal(
    intelligence(d, now).fans[0].labels.has("Rising Superfans"),
    false,
  );
});
test("cooling off needs prior activity and excludes current purchasers", () => {
  const d = input();
  d.events = [event(31), event(60)];
  assert.ok(intelligence(d, now).fans[0].labels.has("Cooling off"));
  d.payments = [payment];
  assert.equal(intelligence(d, now).fans[0].labels.has("Cooling off"), false);
});
test("sales count store once, ignore outsiders and full refunds, keep unattributed sales separate", () => {
  const d = input();
  d.editions = [{ offer_id: "merch-id", kind: "merch" }];
  d.sales = [
    sale,
    { ...sale, id: "legacy", offer_id: "old", created_at: ago(220) },
  ];
  d.payments = [
    payment,
    { ...payment, id: "void", refund: 2000 },
    { ...payment, id: "other", fan_id: "other" },
  ];
  d.visits = [visit];
  const v = intelligence(d, now);
  assert.equal(v.total, 3800);
  assert.equal(v.unattributed, 2000);
  assert.equal(v.sources[0].cents, 1800);
  assert.equal(v.fans[0].labels.has("Repeat buyers"), true);
  assert.equal(v.groups[0].benchmark, null);
});
test("saved VIP edition outranks category follow, paid save no longer counted", () => {
  const d = input();
  d.signals = [
    { fan_id: "0", target: "vip" },
    { fan_id: "0", target: "event" },
  ];
  d.editions = [{ offer_id: "event", kind: "vip" }];
  assert.equal(intelligence(d, now).fans[0].labels.get("VIP"), "Saved edition");
  d.payments = [{ ...payment, offer_id: "event" }];
  assert.equal(
    intelligence(d, now).fans[0].labels.get("VIP"),
    "Previous purchase",
  );
});
test("small markets are withheld and prior-period cohort has 30 members and five buyers minimum", () => {
  const d = input(30);
  d.events = d.members.slice(0, 4).map((m) => event(10, m.fan_id));
  d.payments = d.members
    .slice(0, 4)
    .map((m) => ({ ...payment, id: m.fan_id, fan_id: m.fan_id }));
  const a = intelligence(d, now);
  assert.equal(a.emerging.length, 0);
  assert.equal(a.groups.find((g) => g.name === "Quiet")?.benchmark, null);
  d.events.push(event(10, "4"));
  d.payments.push({ ...payment, id: "4", fan_id: "4" });
  const b = intelligence(d, now);
  assert.equal(b.emerging[0].name, "NASHVILLE, TN");
  assert.equal(b.groups.find((g) => g.name === "Quiet")?.benchmark, 300);
  d.members.pop();
  assert.equal(
    intelligence(d, now).groups.find((g) => g.name === "Quiet")?.benchmark,
    null,
  );
});
test("campaign test gate and strict seven-day enrollment cutoff", () => {
  const d = input(21);
  d.visits = Array.from({ length: 99 }, (_, i) => ({
    ...visit,
    fan_id: i < 21 ? String(i) : null,
  }));
  d.visits[20].visited_at = ago(197);
  d.payments = d.members
    .slice(0, 5)
    .map((m) => ({ ...payment, id: m.fan_id, fan_id: m.fan_id }));
  d.visits.push({ ...visit, campaign: "pilot_qa_sample" });
  let result = intelligence(d, now);
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].joins, 20);
  assert.equal(result.sources[0].test, false);
  d.visits.push({ ...visit, fan_id: null });
  result = intelligence(d, now);
  assert.equal(result.sources[0].test, true);
  assert.equal(result.sources[0].perVisit, 90);
});
test("historical signal check never uses future actions for prior qualification", () => {
  const d = input(3);
  d.events = [
    ...[31, 32, 33, 1, 2, 3, 4].map((n) => event(n)),
    event(61, "1"),
    event(62, "1"),
    event(1, "2"),
    event(2, "2"),
    event(3, "2"),
  ];
  const v = intelligence(d, now);
  assert.deepEqual(v.evidence.rising, { sample: 1, hits: 1 });
  assert.deepEqual(v.evidence.cooling, { sample: 1, hits: 1 });
});
test("early activity needs a recent day and ends at the third distinct day", () => {
  const d = input(3);
  d.events = [
    event(30),
    event(31, "1"),
    event(1, "2"),
    event(2, "2"),
    event(3, "2"),
  ];
  assert.deepEqual(
    intelligence(d, now).fans.map((f) => f.labels.has("Early activity")),
    [true, false, false],
  );
});
