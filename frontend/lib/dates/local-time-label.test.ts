import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatLocalTime, utcTimeLabel } from "./local-time-label.ts";

const now = Date.parse("2026-12-15T12:00:00Z");
// Intl may separate the time and AM/PM with a narrow no-break space.
const plain = (label: string): string => label.replace(/[  ]/g, " ");

describe("formatLocalTime", () => {
  it("shows the viewer's wall-clock time with a short zone name", () => {
    const label = formatLocalTime("2026-12-20T01:00:00.000Z", {
      timeZone: "America/Chicago",
      now,
    });
    assert.equal(plain(label), "Sat, Dec 19, 7:00 PM CST");
  });

  it("follows the zone it is given", () => {
    const label = formatLocalTime("2026-12-20T01:00:00.000Z", {
      timeZone: "America/Los_Angeles",
      now,
    });
    assert.equal(plain(label), "Sat, Dec 19, 5:00 PM PST");
  });

  it("uses the daylight-saving zone name in summer", () => {
    const label = formatLocalTime("2026-07-04T00:30:00.000Z", {
      timeZone: "America/New_York",
      now: Date.parse("2026-06-01T00:00:00Z"),
    });
    assert.equal(plain(label), "Fri, Jul 3, 8:30 PM EDT");
  });

  it("adds the year when the date falls in a different year for the viewer", () => {
    const label = formatLocalTime("2027-01-10T01:30:00.000Z", {
      timeZone: "America/Chicago",
      now,
    });
    assert.equal(plain(label), "Sat, Jan 9, 2027, 7:30 PM CST");
  });

  it("returns a plain message for a value that is not a date", () => {
    assert.equal(formatLocalTime("not a date", { now }), "Time unavailable");
    assert.equal(formatLocalTime(null, { now }), "Time unavailable");
  });
});

describe("utcTimeLabel", () => {
  it("gives the same text on any runtime, marked as UTC", () => {
    assert.equal(utcTimeLabel("2026-12-20T01:00:00.000Z"), "Sun, Dec 20, 2026, 1:00 AM UTC");
    assert.equal(utcTimeLabel("2026-07-04T12:05:00.000Z"), "Sat, Jul 4, 2026, 12:05 PM UTC");
    assert.equal(utcTimeLabel("2026-07-04T00:00:00.000Z"), "Sat, Jul 4, 2026, 12:00 AM UTC");
  });

  it("returns a plain message for a value that is not a date", () => {
    assert.equal(utcTimeLabel(""), "Time unavailable");
    assert.equal(utcTimeLabel(undefined), "Time unavailable");
  });
});
