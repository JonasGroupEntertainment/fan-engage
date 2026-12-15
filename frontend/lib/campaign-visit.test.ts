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

const incoming = {
  community_id: "raelynn",
  channel: "instagram",
  campaign: "spring-tour",
  medium: "link",
  ambassador_token: null,
};
const earlierAt = (visitedAt: string) => ({ ...incoming, visited_at: visitedAt });

describe("hasCountedVisit", () => {
  it("is true for an earlier open of the same link inside the window", () => {
    assert.equal(hasCountedVisit(earlierAt(daysAgo(2)), incoming, now), true);
  });

  it("is false when the browser has no earlier visit on record", () => {
    assert.equal(hasCountedVisit(null, incoming, now), false);
  });

  it("is false when the earlier visit was to a different community", () => {
    const earlier = { ...earlierAt(daysAgo(1)), community_id: "other-artist" };
    assert.equal(hasCountedVisit(earlier, incoming, now), false);
  });

  it("is false when the channel, campaign or medium differs, so the latest link gets credit", () => {
    const earlier = earlierAt(daysAgo(1));
    assert.equal(hasCountedVisit({ ...earlier, channel: "tiktok" }, incoming, now), false);
    assert.equal(hasCountedVisit({ ...earlier, campaign: "fall-tour" }, incoming, now), false);
    assert.equal(hasCountedVisit({ ...earlier, medium: "qr" }, incoming, now), false);
  });

  it("is false when the ambassador differs and true when it is the same ambassador", () => {
    const tokenA = "11111111-1111-4111-8111-111111111111";
    const tokenB = "22222222-2222-4222-8222-222222222222";
    const fromA = { ...incoming, channel: "other", campaign: "ambassadors", ambassador_token: tokenA };
    const earlierFromA = { ...fromA, visited_at: daysAgo(1) };
    assert.equal(hasCountedVisit(earlierFromA, fromA, now), true);
    assert.equal(hasCountedVisit(earlierFromA, { ...fromA, ambassador_token: tokenB }, now), false);
    assert.equal(hasCountedVisit(earlierFromA, { ...fromA, ambassador_token: null }, now), false);
  });

  it("treats a missing ambassador on the stored row as no ambassador", () => {
    const earlier = { ...earlierAt(daysAgo(1)), ambassador_token: undefined };
    assert.equal(hasCountedVisit(earlier, incoming, now), true);
  });

  it("is false once the attribution window has passed", () => {
    const justInside = earlierAt(new Date(now - windowSeconds * 1000 + 1000).toISOString());
    const justOutside = earlierAt(new Date(now - windowSeconds * 1000).toISOString());
    assert.equal(hasCountedVisit(justInside, incoming, now), true);
    assert.equal(hasCountedVisit(justOutside, incoming, now), false);
  });

  it("is false for an unreadable or future visit time", () => {
    assert.equal(hasCountedVisit(earlierAt("nonsense"), incoming, now), false);
    assert.equal(hasCountedVisit(earlierAt(daysAgo(-1)), incoming, now), false);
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

  it("compares the earlier visit on community, link and ambassador", () => {
    assert.match(src, /\.select\("community_id,channel,campaign,medium,ambassador_token,visited_at"\)/);
  });

  it("always answers with the redirect", () => {
    assert.match(src, /NextResponse\.redirect\(/);
    assert.doesNotMatch(src, /status: ?429/);
  });
});
