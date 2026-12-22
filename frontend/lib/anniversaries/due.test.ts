import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ANNIVERSARY_MILESTONES } from "./milestones.ts";
import { LOOKBACK_DAYS, followWindow, fansWhoUsedTheApp } from "./due.ts";

const sixMonths = ANNIVERSARY_MILESTONES.find((m) => m.marker === 0.5)!;

describe("followWindow", () => {
  it("covers the exact day and the days before it, so a missed run is picked up", () => {
    const { from, before } = followWindow(sixMonths, new Date("2026-12-15T14:00:00Z"));
    assert.equal(before, "2026-06-19T00:00:00.000Z");
    assert.equal(from, "2026-06-16T00:00:00.000Z");
    assert.equal(LOOKBACK_DAYS, 3);
  });

  it("still covers a follow the next two days, then lets it go", () => {
    const followed = "2026-06-18T05:00:00.000Z";
    const covers = (day: string) => {
      const w = followWindow(sixMonths, new Date(`${day}T14:00:00Z`));
      return followed >= w.from && followed < w.before;
    };
    assert.deepEqual(
      ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"].map(covers),
      [false, true, true, true, false],
    );
  });
});

describe("fansWhoUsedTheApp", () => {
  const signIns: Record<string, string | null> = { b: "2026-06-01T00:00:00Z", c: null };

  it("keeps active fans and fans who signed in, and drops imports who never did", async () => {
    const asked: string[] = [];
    const { used } = await fansWhoUsedTheApp(
      [
        { id: "a", last_active_date: "2026-12-01" },
        { id: "b", last_active_date: null },
        { id: "c", last_active_date: null },
      ],
      async (id) => {
        asked.push(id);
        return signIns[id];
      },
    );
    assert.deepEqual([...used].sort(), ["a", "b"]);
    assert.deepEqual(asked.sort(), ["b", "c"]);
  });

  it("skips and reports a fan whose lookup fails, and keeps the others", async () => {
    const { used, failures } = await fansWhoUsedTheApp(
      [
        { id: "a", last_active_date: "2026-12-01" },
        { id: "b", last_active_date: null },
        { id: "x", last_active_date: null },
      ],
      async (id) => {
        if (id === "x") throw new Error("auth down");
        return signIns[id];
      },
    );
    assert.deepEqual([...used].sort(), ["a", "b"]);
    assert.equal(failures.length, 1);
  });
});
