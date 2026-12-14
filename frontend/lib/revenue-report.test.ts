import { test } from "node:test";
import assert from "node:assert/strict";
import { orderTotals, recurring, invoiceTotals } from "./revenue-report.ts";

test("monthly equivalent leaves missing prices and periods unresolved", () => {
  assert.deepEqual(recurring(["monthly","annual",null], 1000, 9900), { cents: 1825, unknown: 1, priced: 2 });
  assert.equal(recurring(["monthly"], null, 9900).unknown, 1);
});
test("paid invoices are scoped, positive and counted once", () => {
  const a = { invoice: "one", amount: "1200", currency: "usd", modern: "artist", legacy: null, community_id: null };
  assert.deepEqual(invoiceTotals([a, a, { ...a, invoice: "two", amount: 0 },
    { ...a, modern: "other" }, { ...a, invoice: "three", modern: null, legacy: "artist" },
    { ...a, currency: "gbp" }, { ...a, community_id: "other" }], "artist"),
    { count: 2, cents: 2400, excluded: 2 });
  assert.equal(invoiceTotals([a, { ...a, amount: "200" }], "artist"), null);
});
test("order value separates experiences and merchandise without monetizing points", () => {
  assert.deepEqual(orderTotals([{ cents_spent: 1500, offers: { category: "merch" } },
    { cents_spent: 0, offers: [{ category: "ticket" }] },
    { cents_spent: 2200, offers: { category: "experience" } }]),
    { merch: 1500, experience: 2200, ticket: 0, other: 0, count: 3 });
});
