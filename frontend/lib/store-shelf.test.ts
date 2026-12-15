import { test } from "node:test";
import assert from "node:assert/strict";
import { shelfEntry, type ShelfContext } from "./store-shelf.ts";
import type { Edition } from "./demand.ts";
import type { Order } from "./store.ts";

const now = Date.parse("2026-12-14T00:00:00Z");
const hour = 3600000;
const at = (hours: number) => new Date(now + hours * hour).toISOString();

function edition(overrides: Partial<Edition> = {}, offer: Partial<Edition["offer"]> = {}): Edition {
  return {
    offer_id: "item",
    kind: "digital",
    early_access: false,
    superfan_only: false,
    preview_visible: false,
    ...overrides,
    offer: { id: "item", inventory: 5, active: true, starts_at: at(-48), ends_at: at(48), ...offer },
  } as Edition;
}
function context(overrides: Partial<ShelfContext> = {}): ShelfContext {
  return {
    now,
    mine: [],
    saved: new Set(),
    past: new Set(),
    isMember: true,
    isCheckoutOpen: true,
    isSuperfan: false,
    ...overrides,
  };
}
const order = { offer_id: "item", state: "held" } as Order;

test("an open product is unlocked for every member", () => {
  assert.deepEqual(shelfEntry(edition(), context()), {
    state: "open",
    owned: false,
    locked: false,
    score: 0,
    alert: false,
  });
});

test("a Superfan-only product is locked unless the buyer is a Superfan", () => {
  assert.equal(shelfEntry(edition({ superfan_only: true }), context()).locked, true);
  assert.equal(shelfEntry(edition({ superfan_only: true }), context({ isSuperfan: true })).locked, false);
});

test("a product with no stored Superfan-only flag is treated as Superfan only", () => {
  const { superfan_only: _omitted, ...rest } = edition();
  void _omitted;
  assert.equal(shelfEntry(rest as Edition, context()).locked, true);
});

test("the early-access window is locked unless the buyer is a Superfan", () => {
  const early = edition({ early_access: true }, { starts_at: at(-1) });
  assert.deepEqual(
    [shelfEntry(early, context()).state, shelfEntry(early, context()).locked],
    ["early", true],
  );
  assert.equal(shelfEntry(early, context({ isSuperfan: true })).locked, false);
  const afterWindow = edition({ early_access: true }, { starts_at: at(-25) });
  assert.deepEqual(
    [shelfEntry(afterWindow, context()).state, shelfEntry(afterWindow, context()).locked],
    ["open", false],
  );
});

test("an owned or sold out product drops to the bottom of the ranking", () => {
  const saved = new Set(["item"]);
  assert.equal(shelfEntry(edition(), context({ saved })).score, 4);
  assert.equal(shelfEntry(edition(), context({ saved, mine: [order] })).score, -1);
  assert.equal(shelfEntry(edition({}, { inventory: 0 }), context({ saved })).score, -1);
});

test("a drop alert needs a saved, buyable, unlocked product and an open checkout", () => {
  const saved = new Set(["digital"]);
  assert.equal(shelfEntry(edition(), context({ saved })).alert, true);
  assert.equal(shelfEntry(edition(), context({ saved: new Set(["item"]) })).alert, true);
  const blocked: [Edition, Partial<ShelfContext>][] = [
    [edition(), {}],
    [edition(), { saved, isMember: false }],
    [edition(), { saved, isCheckoutOpen: false }],
    [edition(), { saved, mine: [order] }],
    [edition({ superfan_only: true }), { saved }],
    [edition({}, { inventory: 0 }), { saved }],
    [edition({}, { starts_at: at(1) }), { saved }],
    [edition({ preview_visible: true }, { active: false }), { saved }],
  ];
  for (const [product, overrides] of blocked) {
    assert.equal(shelfEntry(product, context(overrides)).alert, false);
  }
});

test("ranking a product leaves its inputs unchanged", () => {
  const product = Object.freeze(edition());
  const frozen = Object.freeze(context({ mine: Object.freeze([order]) as Order[] }));
  assert.equal(shelfEntry(product, frozen).owned, true);
});
