import { test } from "node:test";
import assert from "node:assert/strict";
import { group, product, tier } from "./classify.ts";

test("tier changes at one, three and seven active days", () => {
  assert.deepEqual([0, 1, 2, 3, 6, 7, 40].map(tier), [
    "Quiet",
    "Participant",
    "Participant",
    "Regular",
    "Regular",
    "Superfan",
    "Superfan",
  ]);
});

test("product maps kinds to a purchase segment or null", () => {
  assert.equal(product("merch"), "Merchandise");
  assert.equal(product("bundle"), "Merchandise");
  assert.equal(product("vip"), "VIP");
  assert.equal(product("experience"), "VIP");
  assert.equal(product("digital"), null);
  assert.equal(product(""), null);
});

test("group keeps rows per fan in their original order", () => {
  const rows = [
    { fan_id: "b", n: 1 },
    { fan_id: "a", n: 2 },
    { fan_id: "b", n: 3 },
  ];
  const grouped = group(rows);
  assert.deepEqual([...grouped.keys()], ["b", "a"]);
  assert.deepEqual(
    grouped.get("b")?.map((r) => r.n),
    [1, 3],
  );
  assert.equal(rows.length, 3);
});
