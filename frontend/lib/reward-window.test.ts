import assert from "node:assert/strict";
import { test } from "node:test";
import { rewardWindowLabel } from "./reward-window.ts";

const drop = { is_drop: true, drops_at: "2026-01-02T00:00:00Z", expires_at: "2026-01-03T00:00:00Z", stock: null };
test("reward availability includes opening and excludes closing", () => {
  assert.equal(rewardWindowLabel(drop, null), "Checking availability");
  assert.equal(rewardWindowLabel(drop, new Date("2026-01-01")), "Coming soon");
  assert.equal(rewardWindowLabel(drop, new Date(drop.drops_at)), null);
  assert.equal(rewardWindowLabel(drop, new Date(drop.expires_at)), "Ended");
});
test("stock and ordinary rewards do not require a clock", () => {
  assert.equal(rewardWindowLabel({ ...drop, stock: 0 }, null), "Sold out");
  assert.equal(rewardWindowLabel({ ...drop, stock: -1 }, null), "Sold out");
  assert.equal(rewardWindowLabel({ ...drop, stock: 1, is_drop: false }, null), null);
  assert.equal(rewardWindowLabel({ ...drop, is_drop: false }, null), null);
});
