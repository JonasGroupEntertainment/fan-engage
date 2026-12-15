import { test } from "node:test";
import assert from "node:assert/strict";
import { collectReceipts } from "./receipts.ts";
import { NOW, ago, emptyInputs } from "./test-fixtures.ts";

const payment = {
  id: "order",
  fan_id: "a",
  created_at: ago(10),
  paid_at: ago(9),
  amount: 2000,
  refund: 200,
  offer_id: "merch-id",
};
const sale = {
  id: "legacy",
  fan_id: "a",
  created_at: ago(40),
  cents_spent: 900,
  offer_id: "old",
  offers: { category: "ticket" },
};
const products = new Map([["merch-id", "merch"]]);

test("store payments are net of refunds and come before other purchases", () => {
  const input = { ...emptyInputs(), payments: [payment], sales: [sale] };
  assert.deepEqual(collectReceipts(input, products, NOW).get("a"), [
    {
      when: Date.parse(ago(9)),
      ordered: Date.parse(ago(10)),
      amount: 1800,
      kind: "merch",
    },
    {
      when: Date.parse(ago(40)),
      ordered: Date.parse(ago(40)),
      amount: 900,
      kind: "ticket",
    },
  ]);
});

test("full refunds and payments dated after the report time are left out", () => {
  const input = {
    ...emptyInputs(),
    payments: [
      { ...payment, refund: 2000 },
      { ...payment, id: "later", paid_at: ago(-1) },
    ],
  };
  assert.equal(collectReceipts(input, products, NOW).size, 0);
});

test("a purchase row that repeats a store payment or edition is not counted twice", () => {
  const input = {
    ...emptyInputs(),
    payments: [payment],
    sales: [
      { ...sale, id: "order" },
      { ...sale, offer_id: "merch-id" },
      { ...sale, offers: null },
    ],
  };
  const receipts = collectReceipts(input, products, NOW).get("a");
  assert.deepEqual(
    receipts?.map((r) => [r.amount, r.kind]),
    [
      [1800, "merch"],
      [900, ""],
    ],
  );
});
