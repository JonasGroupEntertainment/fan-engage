import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { windowSeconds } from "./fan-growth.ts";
import {
  CAMPAIGN_VISIT_RATE_LIMIT,
  hasCountedVisit,
  isVisitId,
  isWithinVisitBudget,
  shouldRecordVisit,
} from "./campaign-visit.ts";

const now = Date.parse("2026-12-15T12:00:00Z");
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
const visitId = "0b0e6c3e-7a51-4c0e-9d53-3d1f6f1f2a10";

describe("isVisitId", () => {
  it("accepts a stored visit id and rejects anything else", () => {
    assert.equal(isVisitId(visitId), true);
    assert.equal(isVisitId(undefined), false);
    assert.equal(isVisitId(""), false);
    assert.equal(isVisitId("not-a-visit-id"), false);
    assert.equal(isVisitId(visitId + "x"), false);
  });
});

describe("hasCountedVisit", () => {
  it("is true for an earlier visit to the same community inside the window", () => {
    const earlier = { community_id: "raelynn", visited_at: daysAgo(2) };
    assert.equal(hasCountedVisit(earlier, "raelynn", now), true);
  });

  it("is false when the browser has no earlier visit on record", () => {
    assert.equal(hasCountedVisit(null, "raelynn", now), false);
  });

  it("is false when the earlier visit was to a different community", () => {
    const earlier = { community_id: "other-artist", visited_at: daysAgo(1) };
    assert.equal(hasCountedVisit(earlier, "raelynn", now), false);
  });

  it("is false once the attribution window has passed", () => {
    const justInside = { community_id: "raelynn", visited_at: new Date(now - windowSeconds * 1000 + 1000).toISOString() };
    const justOutside = { community_id: "raelynn", visited_at: new Date(now - windowSeconds * 1000).toISOString() };
    assert.equal(hasCountedVisit(justInside, "raelynn", now), true);
    assert.equal(hasCountedVisit(justOutside, "raelynn", now), false);
  });

  it("is false for an unreadable or future visit time", () => {
    assert.equal(hasCountedVisit({ community_id: "raelynn", visited_at: "nonsense" }, "raelynn", now), false);
    assert.equal(hasCountedVisit({ community_id: "raelynn", visited_at: daysAgo(-1) }, "raelynn", now), false);
  });
});

describe("isWithinVisitBudget", () => {
  it("allows the visit while the address has budget left", () => {
    assert.equal(isWithinVisitBudget({ allowed: true, remaining: 3, resetAt: daysAgo(0) }), true);
  });

  it("stops counting once the address has used its budget", () => {
    assert.equal(
      isWithinVisitBudget({ allowed: false, reason: "exhausted", remaining: 0, resetAt: daysAgo(0) }),
      false,
    );
  });

  it("keeps counting when the limiter cannot be reached", () => {
    assert.equal(isWithinVisitBudget({ allowed: false, reason: "backend_unavailable" }), true);
  });
});

describe("shouldRecordVisit", () => {
  it("records a first visit that is within budget", () => {
    assert.equal(shouldRecordVisit({ alreadyCounted: false, withinBudget: true }), true);
  });

  it("does not record a repeat open or a visit over budget", () => {
    assert.equal(shouldRecordVisit({ alreadyCounted: true, withinBudget: true }), false);
    assert.equal(shouldRecordVisit({ alreadyCounted: false, withinBudget: false }), false);
  });
});

describe("campaign visit budget", () => {
  it("is a per-address hourly budget the shared limiter accepts", () => {
    assert.equal(CAMPAIGN_VISIT_RATE_LIMIT.scope, "campaign-visit");
    assert.ok(Number.isInteger(CAMPAIGN_VISIT_RATE_LIMIT.limit) && CAMPAIGN_VISIT_RATE_LIMIT.limit > 0);
    assert.ok(CAMPAIGN_VISIT_RATE_LIMIT.windowSeconds > 0 && CAMPAIGN_VISIT_RATE_LIMIT.windowSeconds <= 86_400);
  });
});

describe("campaign link route wiring", () => {
  const src = readFileSync(fileURLToPath(new URL("../app/go/[slug]/route.ts", import.meta.url)), "utf8");

  it("checks the earlier visit and the budget before inserting", () => {
    const insertAt = src.indexOf('.from("fan_acquisition_visits").insert(');
    assert.ok(insertAt > 0);
    assert.ok(src.indexOf("hasCountedVisit(") > 0 && src.indexOf("hasCountedVisit(") < insertAt);
    assert.ok(src.indexOf("shouldRecordVisit(") > 0 && src.indexOf("shouldRecordVisit(") < insertAt);
    assert.match(src, /checkSharedRateLimit\(/);
    assert.equal(src.split('.from("fan_acquisition_visits").insert(').length, 2, "one insert site");
  });

  it("always answers with the redirect", () => {
    assert.match(src, /NextResponse\.redirect\(/);
    assert.doesNotMatch(src, /status: ?429/);
  });
});
