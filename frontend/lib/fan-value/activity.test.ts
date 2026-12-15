import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeDays,
  measureActivity,
  replayCheck,
  tallyEvidence,
} from "./activity.ts";
import { NOW, ago } from "./test-fixtures.ts";

const on = (...days: number[]) =>
  days.map((d) => ({ created_at: ago(d), source: "daily_checkin" }));
const receipt = (days: number) => ({
  when: Date.parse(ago(days)),
  ordered: 0,
  amount: 100,
  kind: "",
});

test("activeDays counts distinct days inside the window only", () => {
  const activity = on(1, 1.1, 20, 45, 70);
  assert.equal(activeDays(activity, NOW, 30, 0), 2);
  assert.equal(activeDays(activity, NOW, 60, 30), 1);
  assert.equal(activeDays(activity, NOW, 90, 60), 1);
});

test("measureActivity reports each comparison window", () => {
  assert.deepEqual(measureActivity(on(2, 10, 20, 45, 100, 130), NOW), {
    days: 4,
    prev: 2,
    recent: 3,
    prior: 1,
    last14: 2,
  });
});

test("the rising check needs three to six days a month ago and activity just before", () => {
  const became = on(31, 33, 36, 45, 2, 4, 6, 10);
  const stalled = on(31, 33, 36);
  const check = (a: typeof became) =>
    replayCheck(a, measureActivity(a, NOW), [], NOW).rising;
  assert.equal(check(became), true);
  assert.equal(check(stalled), false);
  assert.equal(check(on(1, 2, 3)), null);
});

test("the cooling check holds only without recent activity or a purchase", () => {
  const quiet = on(65, 70);
  const counts = measureActivity(quiet, NOW);
  assert.equal(replayCheck(quiet, counts, [], NOW).cooling, true);
  assert.equal(replayCheck(quiet, counts, [receipt(5)], NOW).cooling, false);
  assert.equal(replayCheck(quiet, counts, [receipt(45)], NOW).cooling, null);
  const back = on(65, 70, 3);
  assert.equal(
    replayCheck(back, measureActivity(back, NOW), [], NOW).cooling,
    false,
  );
});

test("tallyEvidence counts samples and hits per rule", () => {
  const checks = [
    { rising: true, cooling: null },
    { rising: false, cooling: true },
    { rising: null, cooling: null },
  ];
  assert.deepEqual(tallyEvidence(checks), {
    rising: { sample: 2, hits: 1 },
    cooling: { sample: 1, hits: 1 },
  });
});
