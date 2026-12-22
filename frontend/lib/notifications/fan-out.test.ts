import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeFirst, inBatches } from "./fan-out.ts";

describe("inBatches", () => {
  it("reaches every fan, a few at a time", async () => {
    const ids = Array.from({ length: 1557 }, (_, i) => `f${i}`);
    const seen: string[] = [];
    let running = 0;
    let peak = 0;
    await inBatches(ids, 25, async (id) => {
      running += 1;
      peak = Math.max(peak, running);
      await Promise.resolve();
      seen.push(id);
      running -= 1;
    });
    assert.equal(new Set(seen).size, 1557);
    assert.ok(peak <= 25, `ran ${peak} at once`);
  });

  it("keeps going when one fan fails", async () => {
    const seen: string[] = [];
    await inBatches(["a", "b", "c"], 1, async (id) => {
      if (id === "a") throw new Error("no");
      seen.push(id);
    });
    assert.deepEqual(seen, ["b", "c"]);
  });
});

describe("activeFirst", () => {
  it("puts fans who use the app ahead of the rest and keeps their order", () => {
    const active = new Set(["c", "d"]);
    assert.deepEqual(activeFirst(["a", "b", "c", "d"], active), ["c", "d", "a", "b"]);
  });
});
