import { test } from "node:test";
import assert from "node:assert/strict";
import { cardPass, cardFinish, walletFields } from "./card-pass.ts";

const source = { community: "Club", preferredName: "Alex", tier: "Gold", points: 40,
  joinedAt: "2025-05-04T00:00:00Z", founder: null, email: "private", accountId: "internal" };
test("only display fields reach the pass and founding status is never inferred", () => {
  const pass = cardPass(source, new Date("2026-05-03"));
  assert.equal(pass.years, 0);
  assert.equal(pass.founder, null);
  assert.equal(pass.balance, 40);
  assert.doesNotMatch(JSON.stringify(pass), /private|internal/);
  assert.equal(cardPass(source, new Date("2026-05-04")).years, 1);
});
test("missing and future dates never unlock an anniversary", () => {
  for (const joinedAt of ["", "bad", "2030-01-01"]) {
    const pass = cardPass({ ...source, joinedAt }, new Date("2026-12-14"));
    assert.equal(pass.since, null);
    assert.equal(pass.years, 0);
  }
});
test("tier finishes are distinct", () => {
  assert.equal(new Set(["Bronze","Silver","Gold","Platinum"].map(cardFinish)).size, 4);
});
test("wallet fields preserve a zero balance and omit private and absent fields", () => {
  const fields = walletFields(cardPass({ ...source, points: 0, joinedAt: "" }, new Date("2026-05-04")));
  assert.deepEqual(fields.map((field) => field.key), ["program", "holder", "tier", "balance"]);
  assert.equal(fields[3].value, 0);
  assert.doesNotMatch(JSON.stringify(fields), /private|internal/);
});
