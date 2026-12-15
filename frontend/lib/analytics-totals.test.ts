import { test } from "node:test";
import assert from "node:assert/strict";
import { LARGE_PAGE_SIZE, readReport } from "./read-report.ts";
import {
  dailyPointsEarned,
  exactCount,
  lastUtcDays,
  rankPostsByArtist,
  rankReferrers,
  sumPointsIssued,
} from "./analytics-totals.ts";

const API_ROW_CAP = 1000;

function pagedSource<T>(items: T[]) {
  const requests: Array<[number, number]> = [];
  const fetchPage = async (from: number, to: number) => {
    requests.push([from, to]);
    const end = Math.min(to + 1, from + API_ROW_CAP);
    return { count: items.length, data: items.slice(from, end), error: null };
  };
  return { fetchPage, requests };
}

test("points issued sums every row of a ledger larger than the API row cap", async () => {
  const ledger = Array.from({ length: 2500 }, () => ({ delta: 10 }));
  const { fetchPage, requests } = pagedSource(ledger);

  const rows = await readReport(fetchPage, LARGE_PAGE_SIZE);

  assert.equal(sumPointsIssued(rows), 25000);
  assert.equal(requests.length, 3);
});

test("the default page size is unchanged for existing callers", async () => {
  const { fetchPage, requests } = pagedSource(Array.from({ length: 600 }, (_, i) => i));

  await readReport(fetchPage);

  assert.deepEqual(requests, [[0, 499], [500, 999]]);
});

test("points issued excludes spends", () => {
  const rows = [{ delta: 100 }, { delta: -40 }, { delta: 25 }, { delta: 0 }];

  assert.equal(sumPointsIssued(rows), 125);
});

test("points issued is unavailable when the read was incomplete", async () => {
  const truncated = await readReport(async (from) => ({
    count: 1500, data: from ? [] : [{ delta: 10 }], error: null,
  }));

  assert.equal(truncated, null);
  assert.equal(sumPointsIssued(truncated), null);
  assert.equal(sumPointsIssued([]), 0);
});

test("lastUtcDays returns whole UTC days, oldest first, ending with today", () => {
  const days = lastUtcDays(new Date("2026-12-15T03:30:00.000Z"), 3);

  assert.deepEqual(days.map((d) => d.date), ["2026-12-13", "2026-12-14", "2026-12-15"]);
  assert.equal(days[0].start.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(days[0].end.toISOString(), "2026-12-14T00:00:00.000Z");
  assert.equal(days[2].end.toISOString(), "2026-12-16T00:00:00.000Z");
});

test("daily points group by UTC day and count earned points only", () => {
  const dates = ["2026-12-13", "2026-12-14", "2026-12-15"];
  const rows = [
    { delta: 50, created_at: "2026-12-13T23:59:59.999+00:00" },
    { delta: 20, created_at: "2026-12-14T00:00:00+00:00" },
    { delta: -500, created_at: "2026-12-14T12:00:00+00:00" },
    // 20:30 on the 14th in New York is already the 15th in UTC.
    { delta: 7, created_at: "2026-12-14T20:30:00-05:00" },
    { delta: 99, created_at: "2026-12-01T10:00:00+00:00" },
  ];

  assert.deepEqual(dailyPointsEarned(rows, dates), {
    "2026-12-13": 50, "2026-12-14": 20, "2026-12-15": 7,
  });
});

test("daily points are unavailable when the ledger read was incomplete", () => {
  assert.equal(dailyPointsEarned(null, ["2026-12-15"]), null);
});

test("daily points do not change the rows they are given", () => {
  const rows = Object.freeze([Object.freeze({ delta: 5, created_at: "2026-12-15T01:00:00Z" })]);

  assert.deepEqual(dailyPointsEarned(rows, ["2026-12-15"]), { "2026-12-15": 5 });
});

test("posts are counted per artist across more rows than the API row cap", async () => {
  const posts = Array.from({ length: 2300 }, (_, i) => ({ artist_slug: i < 1200 ? "late" : "early" }));
  const { fetchPage } = pagedSource(posts);

  const ranked = rankPostsByArtist(await readReport(fetchPage, LARGE_PAGE_SIZE), 5);

  assert.deepEqual(ranked, [{ slug: "late", count: 1200 }, { slug: "early", count: 1100 }]);
});

test("artist ranking keeps only the requested number and is unavailable without rows", () => {
  const rows = [{ artist_slug: "a" }, { artist_slug: "b" }, { artist_slug: "b" }, { artist_slug: "c" }];

  assert.deepEqual(rankPostsByArtist(rows, 1), [{ slug: "b", count: 2 }]);
  assert.equal(rankPostsByArtist(null, 5), null);
});

test("referrers are ranked by verified referrals with either join shape", () => {
  const rows = [
    { referrer_id: "f1", fans: { first_name: "Ana" } },
    { referrer_id: "f2", fans: [{ first_name: "Ben" }] },
    { referrer_id: "f2", fans: [{ first_name: "Ben" }] },
    { referrer_id: "f3", fans: null },
  ];

  assert.deepEqual(rankReferrers(rows, 2), [
    { id: "f2", name: "Ben", count: 2 },
    { id: "f1", name: "Ana", count: 1 },
  ]);
  assert.equal(rankReferrers(null, 5), null);
});

test("an exact count is unavailable on error or a missing count, and zero stays zero", () => {
  assert.equal(exactCount({ count: 12, error: null }), 12);
  assert.equal(exactCount({ count: 0, error: null }), 0);
  assert.equal(exactCount({ count: null, error: null }), null);
  assert.equal(exactCount({ count: 3, error: { message: "timeout" } }), null);
});
