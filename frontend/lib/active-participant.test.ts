import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTIVE_POINT_SOURCES,
  DAILY_VOTE_SOURCE,
  isActiveSource,
  isCountedFan,
  withVoteSource,
} from "./active-participant.ts";

const migration = (name: string) =>
  readFileSync(new URL("../../supabase/migrations/" + name, import.meta.url), "utf8");

function sqlSourceLists(sql: string) {
  return [...sql.matchAll(/source in \(([^)]*)\)/g)].map((match) =>
    match[1].split(",").map((item) => item.trim().replace(/^'|'$/g, "")),
  );
}

test("the TypeScript source list matches the weekly snapshot SQL", () => {
  const sql = migration("20261214171745_artist_growth_advisor.sql");
  assert.deepEqual(sqlSourceLists(sql), [[...ACTIVE_POINT_SOURCES]]);
  assert.match(sql, /from public\.artist_daily_votes v join roster/);
  assert.match(sql, /f\.is_internal=false and f\.suspended=false/);
});

test("the TypeScript source list matches the sales report SQL", () => {
  const sql = migration("20261214174905_artist_revenue_performance.sql");
  assert.deepEqual(sqlSourceLists(sql), [[...ACTIVE_POINT_SOURCES]]);
  assert.match(sql, /union select fan_id from public\.artist_daily_votes/);
  assert.match(sql, /f\.is_internal=false and f\.suspended=false/);
});

test("daily votes and allowlisted points count as activity, other awards do not", () => {
  for (const source of [...ACTIVE_POINT_SOURCES, DAILY_VOTE_SOURCE]) assert.equal(isActiveSource(source), true);
  for (const source of ["badge", "signup_bonus", "anniversary", "purchase", "", null, undefined])
    assert.equal(isActiveSource(source), false);
});

test("votes are tagged with the shared vote source without changing the input", () => {
  const votes = [{ fan_id: "a", created_at: "2026-12-01T00:00:00Z" }];
  assert.deepEqual(withVoteSource(votes), [{ ...votes[0], source: DAILY_VOTE_SOURCE }]);
  assert.deepEqual(Object.keys(votes[0]), ["fan_id", "created_at"]);
});

test("internal, suspended and unknown accounts are not counted", () => {
  assert.equal(isCountedFan({ is_internal: false, suspended: false }), true);
  for (const fan of [
    { is_internal: true, suspended: false },
    { is_internal: false, suspended: true },
    { is_internal: null, suspended: false },
    { is_internal: false, suspended: null },
  ]) assert.equal(isCountedFan(fan), false);
});
