import { test } from "node:test";
import assert from "node:assert/strict";
import { rankSources, tallyCampaigns } from "./campaigns.ts";
import { benchmarkGroups, tallyCohorts } from "./cohorts.ts";
import { emergingMarkets, marketName, tallyMarkets } from "./markets.ts";
import { day } from "./types.ts";
import { NOW, ago } from "./test-fixtures.ts";

const at = (days: number) => Date.parse(ago(days));
const receipt = (days: number, amount = 500) => ({
  when: at(days),
  ordered: at(days),
  amount,
  kind: "",
});

test("marketName needs a city and a region", () => {
  assert.equal(
    marketName({ city: " austin ", home_region: "tx" }),
    "AUSTIN, TX",
  );
  assert.equal(marketName({ city: "Austin", home_region: null }), null);
  assert.equal(marketName({ city: " ", home_region: "TX" }), null);
});

test("tallyMarkets counts residents and emergingMarkets needs five active and growth", () => {
  const resident = (
    place: string | null,
    recent: number,
    prior: number,
    label?: "VIP",
  ) => ({
    place,
    fan: {
      recent,
      prior,
      joined: at(recent ? 10 : 100),
      labels: new Map(label ? [[label, "Saved edition"]] : []),
    },
  });
  const residents = [
    ...Array.from({ length: 5 }, (_, i) =>
      resident("AUSTIN, TX", 1, i < 2 ? 1 : 0, "VIP"),
    ),
    ...Array.from({ length: 4 }, () => resident("RENO, NV", 1, 0)),
    resident("RENO, NV", 0, 1),
    resident(null, 1, 1),
  ];
  const markets = tallyMarkets(residents, NOW);
  assert.deepEqual(markets, [
    {
      name: "AUSTIN, TX",
      size: 5,
      current: 5,
      previous: 2,
      joins: 5,
      intent: 5,
    },
    { name: "RENO, NV", size: 5, current: 4, previous: 1, joins: 4, intent: 0 },
  ]);
  assert.deepEqual(
    emergingMarkets(markets).map((m) => m.name),
    ["AUSTIN, TX"],
  );
});

test("tallyCohorts counts today's tier and history only for earlier members", () => {
  const start = NOW - 90 * day;
  const rows = [
    {
      prev: 0,
      fan: { days: 8, joined: at(200), purchases: [receipt(10), receipt(120)] },
    },
    { prev: 4, fan: { days: 0, joined: at(200), purchases: [] } },
    { prev: 0, fan: { days: 1, joined: at(30), purchases: [receipt(5)] } },
  ];
  assert.deepEqual(
    [...tallyCohorts(rows, start)],
    [
      ["Superfan", { sample: 0, buyers: 0, cents: 0, current: 1 }],
      ["Quiet", { sample: 1, buyers: 1, cents: 500, current: 1 }],
      ["Regular", { sample: 1, buyers: 0, cents: 0, current: 0 }],
      ["Participant", { sample: 0, buyers: 0, cents: 0, current: 1 }],
    ],
  );
});

test("benchmarkGroups withholds a benchmark below 30 members or 5 buyers", () => {
  const cohorts = new Map([
    ["Quiet", { sample: 30, buyers: 5, cents: 10010, current: 3 }],
    ["Regular", { sample: 29, buyers: 9, cents: 9000, current: 2 }],
    ["Superfan", { sample: 40, buyers: 4, cents: 9000, current: 1 }],
  ]);
  assert.deepEqual(
    benchmarkGroups(cohorts).map((g) => [g.name, g.benchmark]),
    [
      ["Quiet", 334],
      ["Regular", null],
      ["Superfan", null],
    ],
  );
});

test("tallyCampaigns credits a join within seven days after the visit", () => {
  const visit = (fan_id: string | null, days: number, campaign = "show") => ({
    fan_id,
    campaign,
    channel: "concert",
    medium: "qr",
    visited_at: ago(days),
  });
  const members = new Map([
    [
      "a",
      {
        joined: at(100),
        recent: 2,
        purchases: [receipt(50, 700), receipt(150, 900)],
      },
    ],
    ["b", { joined: at(100), recent: 0, purchases: [] }],
  ]);
  const visits = [
    visit("a", 101),
    visit("b", 107),
    visit("b", 99),
    visit(null, 3),
    visit("a", 101, "pilot_qa_x"),
  ];
  assert.deepEqual(tallyCampaigns(visits, members), {
    campaigns: [
      {
        name: "concert / show / qr",
        visits: 4,
        joins: 1,
        buyers: 1,
        cents: 700,
        repeat: 1,
      },
    ],
    credited: 700,
  });
});

test("rankSources puts test-ready campaigns first and names the next step", () => {
  const row = (
    name: string,
    visits: number,
    joins: number,
    buyers: number,
    cents: number,
    repeat: number,
  ) => ({
    name,
    visits,
    joins,
    buyers,
    cents,
    repeat,
  });
  const ranked = rankSources([
    row("few", 10, 5, 5, 9000, 5),
    row("copy", 100, 19, 5, 100, 5),
    row("onboard", 100, 20, 4, 100, 4),
    row("offer", 100, 20, 4, 100, 5),
    row("ready", 200, 20, 5, 200, 5),
  ]);
  assert.deepEqual(
    ranked.map((c) => [c.name, c.test, c.action]),
    [
      ["ready", true, "Test a small increase"],
      ["few", false, "Collect more visits"],
      ["onboard", false, "Improve onboarding"],
      ["offer", false, "Test an offer"],
      ["copy", false, "Test signup copy"],
    ],
  );
  assert.equal(ranked[0].perVisit, 1);
});
