import { test } from "node:test";
import assert from "node:assert/strict";
import {
  paginate,
  segmentCounts,
  segmentHref,
  segmentMatches,
} from "./audience.ts";
import type { Segment } from "./types.ts";

const fan = (
  id: string,
  labels: [Segment, string][],
  rest: Partial<{
    consent: boolean;
    days: number;
    recent: number;
    prior: number;
    value: number;
  }> = {},
) => ({
  id,
  labels: new Map(labels),
  consent: false,
  days: 0,
  recent: 0,
  prior: 0,
  value: 0,
  ...rest,
});

test("segmentCounts lists every segment and applies the opt-in filter", () => {
  const fans = [
    fan("a", [["VIP", "Saved edition"]], { consent: true }),
    fan("b", [
      ["VIP", "Category follow"],
      ["Repeat buyers", "2 paid orders"],
    ]),
  ];
  const count = (consent: boolean) =>
    Object.fromEntries(
      segmentCounts(fans, consent).map((c) => [c.key, c.count]),
    );
  assert.deepEqual(count(false), {
    "Early activity": 0,
    "Rising Superfans": 0,
    "Cooling off": 0,
    Merchandise: 0,
    VIP: 2,
    "Repeat buyers": 1,
  });
  assert.equal(count(true).VIP, 1);
  assert.equal(count(true)["Repeat buyers"], 0);
});

test("segmentMatches orders each segment by its own signal", () => {
  const ids = (segment: Segment, fans: ReturnType<typeof fan>[]) =>
    segmentMatches(fans, segment, false).map((f) => f.id);
  const rising: [Segment, string][] = [["Rising Superfans", ""]];
  assert.deepEqual(
    ids("Rising Superfans", [
      fan("a", rising, { days: 3, recent: 3 }),
      fan("b", rising, { days: 5 }),
      fan("c", rising, { days: 5, recent: 2 }),
    ]),
    ["c", "b", "a"],
  );
  const cooling: [Segment, string][] = [["Cooling off", ""]];
  assert.deepEqual(
    ids("Cooling off", [
      fan("a", cooling, { prior: 2 }),
      fan("b", cooling, { prior: 6 }),
    ]),
    ["b", "a"],
  );
  const repeat: [Segment, string][] = [["Repeat buyers", ""]];
  assert.deepEqual(
    ids("Repeat buyers", [
      fan("a", repeat, { value: 10 }),
      fan("b", repeat, { value: 90 }),
    ]),
    ["b", "a"],
  );
  assert.deepEqual(
    ids("VIP", [
      fan("a", [["VIP", "Previous purchase"]], { recent: 9 }),
      fan("b", [["VIP", "Category follow"]]),
      fan("c", [["VIP", "Saved edition"]]),
      fan("d", [["VIP", "Saved edition"]], { recent: 1 }),
      fan("e", [["Merchandise", "Saved edition"]]),
    ]),
    ["d", "c", "b", "a"],
  );
});

test("segmentMatches returns a new list and leaves the roster order alone", () => {
  const fans = [
    fan("a", [["Repeat buyers", ""]], { value: 1 }),
    fan("b", [["Repeat buyers", ""]], { value: 2 }),
  ];
  segmentMatches(fans, "Repeat buyers", false);
  assert.deepEqual(
    fans.map((f) => f.id),
    ["a", "b"],
  );
});

test("paginate clamps the requested page to the pages available", () => {
  assert.deepEqual(paginate(0, undefined), { page: 1, pages: 1 });
  assert.deepEqual(paginate(20, "2"), { page: 1, pages: 1 });
  assert.deepEqual(paginate(21, "2"), { page: 2, pages: 2 });
  assert.deepEqual(paginate(95, "99"), { page: 5, pages: 5 });
  assert.deepEqual(paginate(95, "-3"), { page: 1, pages: 5 });
  assert.deepEqual(paginate(95, "abc"), { page: 1, pages: 5 });
  assert.deepEqual(paginate(95, "3rd"), { page: 3, pages: 5 });
});

test("segmentHref encodes the segment and keeps the opt-in filter", () => {
  assert.equal(
    segmentHref("/admin/analytics/x", "Cooling off", false),
    "/admin/analytics/x/value?segment=Cooling%20off&page=1#audience",
  );
  assert.equal(
    segmentHref("/r", "VIP", true, 3),
    "/r/value?segment=VIP&page=3&consent=yes#audience",
  );
});
