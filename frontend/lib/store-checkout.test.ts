import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ageBlock } from "./store-checkout.ts";

const NOW = new Date("2026-12-15T12:00:00Z");

describe("ageBlock", () => {
  it("lets a buyer who is 18 or older continue", () => {
    assert.equal(ageBlock("2008-12-15", NOW), null);
    assert.equal(ageBlock("1990-01-01", NOW), null);
  });

  it("stops a buyer who is under 18", () => {
    assert.equal(ageBlock("2008-12-16", NOW), "adult");
    assert.equal(ageBlock("2012-06-01", NOW), "adult");
  });

  it("asks for a date of birth when the age cannot be established", () => {
    for (const stored of [
      null,
      undefined,
      "",
      "not-a-date",
      "2001-02-30",
      20080101,
      {},
    ]) {
      assert.equal(ageBlock(stored, NOW), "birthdate");
    }
  });
});
