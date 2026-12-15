import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_RATE_SAMPLE, hasRateSample, percent, rate, rateTile, tooFewNote } from "./rate.ts";
import { percent as legacyPercent } from "./artist-intelligence.ts";

test("the floor matches the small-group rule used for markets and buyers", () => {
  assert.equal(MIN_RATE_SAMPLE, 5);
  assert.equal(hasRateSample(4), false);
  assert.equal(hasRateSample(5), true);
});

test("percent is unchanged and still exported from its original module", () => {
  assert.equal(percent(1, 8), "12.5%");
  assert.equal(percent(0, 0), "N/A");
  assert.equal(legacyPercent, percent);
});

test("a rate is withheld below the floor and explained in plain words", () => {
  assert.equal(rate(1, 2), "Too few fans for a rate yet");
  assert.equal(rate(0, 4, "visits"), "Too few visits for a rate yet");
  assert.equal(rate(1, 2, "voters", " of voters"), "Too few voters for a rate yet");
  assert.equal(tooFewNote("visits"), "Too few visits for a rate yet");
});

test("a rate is shown at the floor and above, and no denominator stays N/A", () => {
  assert.equal(rate(1, 5), "20.0%");
  assert.equal(rate(3, 6, "voters", " of voters"), "50.0% of voters");
  assert.equal(rate(0, 0), "N/A");
});

test("a headline tile shows raw counts with the note when the sample is small", () => {
  assert.deepEqual(rateTile(1, 2, "1 of 2 returned"), ["1 of 2", "Too few fans for a rate yet"]);
  assert.deepEqual(rateTile(0, 3, "0 joins / 3 visits", "visits"), ["0 of 3", "Too few visits for a rate yet"]);
  assert.deepEqual(rateTile(5, 10, "5 of 10 returned"), ["50.0%", "5 of 10 returned"]);
  assert.deepEqual(rateTile(0, 0, "0 of 0 returned"), ["N/A", "0 of 0 returned"]);
});
