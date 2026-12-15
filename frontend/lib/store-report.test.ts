import { test } from "node:test";
import assert from "node:assert/strict";
import { storeTotals, type EditionStats } from "./store-report.ts";

const edition = (isActive: boolean, fixedCost: number) => ({
  fixed_cost: fixedCost,
  offer: { active: isActive },
});
const stats = (overrides: Partial<EditionStats> = {}): EditionStats => ({
  gross: 0,
  refunds: 0,
  costs: 0,
  net: 0,
  count: 0,
  ...overrides,
});

test("store totals are zero when there are no editions", () => {
  assert.deepEqual(storeTotals([], []), { gross: 0, refunds: 0, costs: 0, net: 0, reserve: 0 });
});

test("store totals add each figure across editions", () => {
  const totals = storeTotals(
    [edition(true, 1000), edition(true, 500)],
    [
      stats({ gross: 3000, refunds: 1500, costs: 1700, net: -200, count: 2 }),
      stats({ gross: 900, refunds: 0, costs: 560, net: 340, count: 1 }),
    ],
  );
  assert.deepEqual(totals, { gross: 3900, refunds: 1500, costs: 2260, net: 140, reserve: 0 });
});

test("the setup reserve counts only offline editions without a captured order", () => {
  const products = [edition(false, 1000), edition(false, 700), edition(true, 400), edition(true, 90)];
  const perEdition = [stats(), stats({ count: 1 }), stats(), stats({ count: 3 })];
  assert.equal(storeTotals(products, perEdition).reserve, 1000);
});

test("store totals leave their inputs unchanged", () => {
  const products = Object.freeze([Object.freeze(edition(false, 250))]);
  const perEdition = Object.freeze([Object.freeze(stats({ gross: 10, net: 10 }))]);
  assert.equal(storeTotals(products, perEdition).reserve, 250);
});
