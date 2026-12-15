import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isoInstantToMs } from "./iso-instant.ts";

describe("isoInstantToMs", () => {
  it("reads a UTC instant as the browser sends it", () => {
    assert.equal(isoInstantToMs("2026-12-20T01:00:00.000Z"), Date.UTC(2026, 11, 20, 1));
    assert.equal(isoInstantToMs("2026-12-20T01:00:00Z"), Date.UTC(2026, 11, 20, 1));
    assert.equal(isoInstantToMs(" 2026-12-20T01:00:00.000Z "), Date.UTC(2026, 11, 20, 1));
  });

  it("rejects a time with no zone instead of guessing one", () => {
    assert.equal(isoInstantToMs("2026-12-20T01:00"), null);
    assert.equal(isoInstantToMs("2026-12-20T01:00:00"), null);
    assert.equal(isoInstantToMs("2026-12-20"), null);
  });

  it("rejects blank, malformed and impossible values", () => {
    for (const value of ["", "   ", "tomorrow", "2026-12-20T01:00:00+01:00", "2026-02-30T01:00:00.000Z", "2026-13-01T00:00:00.000Z", "2026-12-20T25:00:00.000Z", "2026-12-20T01:00:00.000Zjunk"]) {
      assert.equal(isoInstantToMs(value), null, value);
    }
    assert.equal(isoInstantToMs(null), null);
    assert.equal(isoInstantToMs(undefined), null);
  });
});
