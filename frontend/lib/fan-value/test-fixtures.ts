// Deterministic inputs shared by the fan value tests. No randomness, no clock.
import { day, type Inputs } from "../fan-value.ts";

export const NOW = Date.parse("2026-12-14T14:00:00Z");
export const ago = (days: number) => new Date(NOW - day * days).toISOString();

export function emptyInputs(): Inputs {
  return {
    members: [],
    events: [],
    signals: [],
    editions: [],
    sales: [],
    payments: [],
    visits: [],
  };
}

const profile = {
  first_name: "Ava",
  city: "Nashville",
  home_region: "TN",
  email_opted_in: true,
  email_consent_at: ago(100),
};

/** Three hand-written members: a rising buyer, a cooling fan and a newcomer. */
export function smallInputs(): Inputs {
  const checkin = (fan_id: string, days: number) => ({
    fan_id,
    created_at: ago(days),
    source: "daily_checkin",
  });
  return {
    members: [
      { fan_id: "rising", joined_at: ago(200), fans: profile },
      {
        fan_id: "cooling",
        joined_at: ago(150),
        fans: { ...profile, first_name: " Ben ", email_consent_at: null },
      },
      {
        fan_id: "newcomer",
        joined_at: ago(3),
        fans: { ...profile, first_name: null, city: null, home_region: null },
      },
    ],
    events: [
      ...[2, 5, 9, 33].map((d) => checkin("rising", d)),
      ...[35, 41, 52].map((d) => checkin("cooling", d)),
      { fan_id: "newcomer", created_at: ago(1), source: "fan_vote" },
      { fan_id: "newcomer", created_at: ago(2), source: "badge" },
    ],
    signals: [
      { fan_id: "rising", target: "vip-id" },
      { fan_id: "cooling", target: "merch" },
    ],
    editions: [
      { offer_id: "merch-id", kind: "merch" },
      { offer_id: "vip-id", kind: "vip" },
    ],
    sales: [
      {
        id: "legacy-1",
        fan_id: "rising",
        created_at: ago(120),
        cents_spent: 1500,
        offer_id: "old-ticket",
        offers: { category: "ticket" },
      },
    ],
    payments: [
      {
        id: "order-1",
        fan_id: "rising",
        created_at: ago(12),
        paid_at: ago(11),
        amount: 4000,
        refund: 500,
        offer_id: "merch-id",
      },
    ],
    visits: [
      {
        fan_id: "rising",
        campaign: "fall-tour",
        channel: "instagram",
        medium: "link",
        visited_at: ago(202),
      },
      {
        fan_id: null,
        campaign: "fall-tour",
        channel: "instagram",
        medium: "link",
        visited_at: ago(30),
      },
    ],
  };
}

const PLACES: [string | null, string | null][] = [
  ["Nashville", "TN"],
  [" austin ", "tx"],
  ["Denver", "CO"],
  ["Tulsa", null],
  [null, null],
];
const JOINED_DAYS_AGO = [200, 200, 120, 95, 89, 40, 20];
const ACTIVE_DAY_PATTERNS = [
  [],
  [1],
  [2, 20],
  [3, 5, 9],
  [1, 2, 3, 4, 5, 6, 7, 8],
  [35, 40, 50],
  [31, 33, 36, 45, 2, 4, 6, 10],
  [65, 70, 80],
  [100, 110, 125, 12],
  [95, 140, 141, 142, 143, 150, 151, 160],
];
const SOURCES = ["daily_checkin", "fan_vote", "challenge", "badge"];
const EDITIONS = [
  { offer_id: "merch-id", kind: "merch" },
  { offer_id: "bundle-id", kind: "bundle" },
  { offer_id: "vip-id", kind: "vip" },
  { offer_id: "exp-id", kind: "experience" },
  { offer_id: "digital-id", kind: "digital" },
];
const SIGNAL_TARGETS = [
  "merch",
  "vip-id",
  "exp-id",
  "unknown",
  "vip",
  "merch-id",
];
const CAMPAIGNS = [
  { campaign: "fall-tour", channel: "instagram", medium: "link" },
  { campaign: "arena-night", channel: "concert", medium: "qr" },
  { campaign: "pilot_qa_rehearsal", channel: "other", medium: "link" },
  { campaign: "acoustic", channel: "youtube", medium: "link" },
  { campaign: "duet", channel: "tiktok", medium: "link" },
];

function largeMembers(count: number): Inputs["members"] {
  return Array.from({ length: count }, (_, i) => {
    const [city, home_region] = PLACES[i % PLACES.length];
    return {
      fan_id: "fan-" + String(i).padStart(3, "0"),
      joined_at: ago(JOINED_DAYS_AGO[i % JOINED_DAYS_AGO.length]),
      fans: {
        first_name: i % 6 === 0 ? null : i % 6 === 1 ? "  " : " Fan" + i + " ",
        city,
        home_region,
        email_opted_in: i % 4 === 0 ? null : i % 4 !== 1,
        email_consent_at: i % 3 === 0 ? null : ago(30 + i),
      },
    };
  });
}

function largeEvents(members: Inputs["members"]): Inputs["events"] {
  return members.flatMap((m, i) => [
    ...ACTIVE_DAY_PATTERNS[i % ACTIVE_DAY_PATTERNS.length].map((d, j) => ({
      fan_id: m.fan_id,
      created_at: ago(d + (i % 2) / 4),
      source: SOURCES[(i + j) % (i % 5 === 0 ? 4 : 3)],
    })),
    // One action before joining and one dated in the future.
    { fan_id: m.fan_id, created_at: ago(210), source: "daily_checkin" },
    { fan_id: m.fan_id, created_at: ago(-2), source: "daily_checkin" },
  ]);
}

function largePayments(members: Inputs["members"]): Inputs["payments"] {
  return members.flatMap((m, i) =>
    i % 3 !== 0
      ? []
      : Array.from({ length: 1 + (i % 4) }, (_, j) => ({
          id: "order-" + i + "-" + j,
          fan_id: m.fan_id,
          created_at: ago(10 + 25 * j + (i % 7)),
          paid_at: ago(j === 3 ? -1 : 9 + 25 * j + (i % 7)),
          amount: 1000 + 250 * ((i + j) % 9),
          refund:
            (i + j) % 5 === 0 ? 1000 + 250 * ((i + j) % 9) : 100 * (j % 2),
          offer_id: EDITIONS[(i + j) % EDITIONS.length].offer_id,
        })),
  );
}

function largeSales(members: Inputs["members"]): Inputs["sales"] {
  const legacy = members.flatMap((m, i) =>
    i % 4 !== 1
      ? []
      : [
          {
            id: "legacy-" + i,
            fan_id: m.fan_id,
            created_at: ago(15 + 9 * (i % 20)),
            cents_spent: 700 + 35 * i,
            offer_id: i % 8 === 1 ? "old-" + i : "merch-id",
            offers:
              i % 3 === 0
                ? null
                : { category: i % 3 === 1 ? "merch" : "ticket" },
          },
        ],
  );
  return [
    ...legacy,
    {
      id: "order-0-0",
      fan_id: "fan-000",
      created_at: ago(10),
      cents_spent: 1000,
      offer_id: "old-duplicate",
      offers: { category: "vip" },
    },
    {
      id: "outsider",
      fan_id: "not-a-member",
      created_at: ago(10),
      cents_spent: 900,
      offer_id: "old-outsider",
      offers: { category: "experience" },
    },
  ];
}

function largeVisits(members: Inputs["members"]): Inputs["visits"] {
  const joins = members.map((m, i) => ({
    ...CAMPAIGNS[i % 7 === 0 ? 2 : i % 3 === 0 ? 0 : i % 11 === 2 ? 3 : 1],
    fan_id: m.fan_id,
    visited_at: new Date(
      Date.parse(m.joined_at) - day * ((i % 9) - 0.5),
    ).toISOString(),
  }));
  const anonymous = Array.from({ length: 380 }, (_, i) => ({
    ...CAMPAIGNS[i < 110 ? 4 : i % 3],
    fan_id: i % 50 === 0 ? "not-a-member" : null,
    visited_at: ago(1 + (i % 80)),
  }));
  return [...joins, ...anonymous];
}

/** A roster large enough to reach every threshold in the report. */
export function largeInputs(count = 120): Inputs {
  const members = largeMembers(count);
  return {
    members,
    events: largeEvents(members),
    signals: members.flatMap((m, i) =>
      i % 2
        ? []
        : [0, 1].map((j) => ({
            fan_id: m.fan_id,
            target: SIGNAL_TARGETS[(i / 2 + j * 3) % 6],
          })),
    ),
    editions: EDITIONS,
    sales: largeSales(members),
    payments: largePayments(members),
    visits: largeVisits(members),
  };
}
