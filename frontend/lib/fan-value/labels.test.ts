import { test } from "node:test";
import assert from "node:assert/strict";
import { fanLabels } from "./labels.ts";
import { NOW, ago } from "./test-fixtures.ts";

const quiet = { days: 0, prev: 0, recent: 0, prior: 0, last14: 0 };
const catalog = {
  products: new Map([
    ["vip-id", "vip"],
    ["merch-id", "merch"],
  ]),
  purchased: new Set<string>(),
};
const receipt = (kind: string, days = 5) => ({
  when: Date.parse(ago(days)),
  ordered: 0,
  amount: 100,
  kind,
});
const labels = (
  counts = quiet,
  purchases = [receipt("")].slice(1),
  targets: string[] = [],
  bought = catalog,
) => [
  ...fanLabels(
    "a",
    counts,
    purchases,
    targets.map((target) => ({ fan_id: "a", target })),
    bought,
    NOW,
  ),
];

test("engagement labels follow active-day counts", () => {
  assert.deepEqual(labels({ ...quiet, days: 1, recent: 1 }), [
    ["Early activity", "First active day in 90"],
  ]);
  assert.deepEqual(labels({ ...quiet, days: 2, recent: 2 }), [
    ["Early activity", "Two active days in 90"],
  ]);
  assert.deepEqual(labels({ ...quiet, days: 4, recent: 2, last14: 1 }), [
    ["Rising Superfans", "4 active days · 3 more to seven"],
  ]);
  assert.deepEqual(labels({ ...quiet, days: 7, recent: 7, last14: 7 }), []);
});

test("cooling off is withheld after a purchase in the last 30 days", () => {
  const counts = { ...quiet, days: 3, prior: 3 };
  assert.deepEqual(labels(counts), [
    ["Cooling off", "3 days in prior month · none in last 30 days"],
  ]);
  assert.deepEqual(labels(counts, [receipt("", 10)]), []);
  assert.deepEqual(labels(counts, [receipt("", 40)]), [
    ["Cooling off", "3 days in prior month · none in last 30 days"],
  ]);
});

test("purchases label repeat buyers and the product bought", () => {
  assert.deepEqual(labels(quiet, [receipt("merch"), receipt("experience")]), [
    ["Repeat buyers", "2 paid orders"],
    ["Merchandise", "Previous purchase"],
    ["VIP", "Previous purchase"],
  ]);
});

test("a saved edition outranks a category follow and a purchase hides the save", () => {
  assert.deepEqual(labels(quiet, [], ["vip", "merch"]), [
    ["VIP", "Category follow"],
    ["Merchandise", "Category follow"],
  ]);
  assert.deepEqual(labels(quiet, [], ["vip", "vip-id"]), [
    ["VIP", "Saved edition"],
  ]);
  assert.deepEqual(labels(quiet, [], ["vip-id", "vip"]), [
    ["VIP", "Saved edition"],
  ]);
  assert.deepEqual(labels(quiet, [receipt("vip")], ["vip"]), [
    ["VIP", "Previous purchase"],
  ]);
  const bought = { ...catalog, purchased: new Set(["a/vip-id"]) };
  assert.deepEqual(labels(quiet, [], ["vip-id", "digital"], bought), []);
});
