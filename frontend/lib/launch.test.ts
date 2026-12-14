import { test } from "node:test";
import assert from "node:assert/strict";
import { calendar, countdown, initial, parsePlan, schedule } from "./launch.ts";
import { stageIdeas } from "./launch-advisor.ts";
import { recommendations, type Snapshot } from "./growth-advisor.ts";
import { concertLink } from "./artist-invites.ts";

const date = "2027-02-28T23:00:00.000Z";
const form = () => {
  const f = new FormData();
  for (const [key, value] of Object.entries({
    stage: "prelaunch",
    campaign: "tour-27",
    launch: date.slice(0, 16),
    sales30: "90.05",
    visits1: "50",
    joins1: "20",
  }))
    f.set(key, value);
  f.append("task", "profile");
  f.append("task", "profile");
  f.append("task", "other");
  return f;
};
test("prelaunch starts with no date, no commitments, and valid venue codes", () => {
  const plan = initial("raelynn");
  assert.equal(plan.stage, "prelaunch");
  assert.equal(plan.launch_at, null);
  assert.deepEqual(plan.targets, {});
  assert.equal(initial("another").stage, "growth");
  assert.ok(
    concertLink("https://example.org", "a", plan.campaign, "merch")?.includes(
      "campaign=raelynn-launch-merch",
    ),
  );
});
test("server accepts UTC schedule, known tasks and cents", () => {
  const p = parsePlan("raelynn", form())!;
  assert.equal(p.launch_at, date);
  assert.equal(p.targets.sales30, 9005);
  assert.deepEqual(p.tasks, ["profile"]);
});
test("reject unsupported stages, reserved campaigns, invalid times and decreasing goals", () => {
  for (const [k, v] of [
    ["stage", "constructor"],
    ["launch", "2027-02-30T00:00"],
    ["campaign", "pilot_qa_demo"],
    ["campaign", "test?evil"],
    ["joins1", "51"],
    ["visits30", "49"],
    ["sales60", "90"],
    ["sales60", "-1"],
    ["sales60", "1.001"],
  ]) {
    const f = form();
    f.set(k, v);
    assert.equal(parsePlan("a", f), null);
  }
});
test("schedule crosses month boundaries without local timezone drift", () => {
  const now = Date.parse(date);
  assert.equal(countdown(date, now - 60000), "0d 0h 1m");
  assert.equal(countdown(date, now), "First 24 hours");
  assert.equal(countdown(date, now + 86400000), "Review period");
  assert.equal(schedule(date)[3].date, "2027-03-01T23:00:00.000Z");
  const ics = calendar("raelynn", date, date);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 7);
  assert.match(ics, /DTSTART:20270228T230000Z/);
  assert.doesNotMatch(ics, /ATTENDEE|ORGANIZER|METHOD:REQUEST/);
});
const s: Snapshot = {
  members: 20,
  active: 1,
  previous: 10,
  retained: 0,
  repeat: 0,
  joined: 0,
  visits: 0,
  joins: 0,
  consent: 0,
  located: 0,
  voters: 0,
  market: null,
  best: null,
};
test("prelaunch is preparation, even with no members or low engagement", () => {
  for (const members of [0, 20]) {
    const ideas = stageIdeas({ ...s, members }, "prelaunch");
    assert.equal(ideas.length, 5);
    assert.equal(ideas[0].id, "acquisition");
    assert.doesNotMatch(JSON.stringify(ideas), /did not|lost|inactive|churn/);
  }
});
test("active growth stays compatible, maintenance favors continuity, reactivation starts with permissions", () => {
  assert.deepEqual(stageIdeas(s, "growth"), recommendations(s));
  assert.equal(stageIdeas(s, "maintenance")[0].id, "return");
  assert.equal(stageIdeas(s, "reactivation")[0].id, "permission");
});
