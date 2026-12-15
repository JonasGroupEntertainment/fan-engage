import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import type { AdminAuthzContext, AdminRole } from "./admin-authz.ts";
import {
  ANALYTICS_ACTION_MIN_ROLE,
  canRunAnalyticsAction,
  type AnalyticsAction,
} from "./analytics-action-roles.ts";

function readRepo(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
}

function adminWithRole(role: AdminRole | null): AdminAuthzContext {
  return {
    isSuperAdmin: false,
    communities: ["raelynn"],
    currentCommunityId: "raelynn",
    role,
  };
}

const ALL_ACTIONS: AnalyticsAction[] = [
  "publishChallengeNote",
  "setWeeklyGoals",
  "requestAdvisorRanking",
];

describe("analytics action roles", () => {
  it("lets no analytics action run for a viewer, a missing role or a signed-out caller", () => {
    for (const action of ALL_ACTIONS) {
      assert.equal(canRunAnalyticsAction(adminWithRole("viewer"), "raelynn", action), false);
      assert.equal(canRunAnalyticsAction(adminWithRole(null), "raelynn", action), false);
      assert.equal(canRunAnalyticsAction(null, "raelynn", action), false);
    }
  });

  it("lets an editor publish challenge notes and request a ranking, like other content actions", () => {
    const editor = adminWithRole("editor");
    assert.equal(canRunAnalyticsAction(editor, "raelynn", "publishChallengeNote"), true);
    assert.equal(canRunAnalyticsAction(editor, "raelynn", "requestAdvisorRanking"), true);
  });

  it("requires admin or owner to set weekly goals", () => {
    assert.equal(canRunAnalyticsAction(adminWithRole("editor"), "raelynn", "setWeeklyGoals"), false);
    assert.equal(canRunAnalyticsAction(adminWithRole("admin"), "raelynn", "setWeeklyGoals"), true);
    assert.equal(canRunAnalyticsAction(adminWithRole("owner"), "raelynn", "setWeeklyGoals"), true);
  });

  it("refuses every action in a community the admin is not working in", () => {
    const owner = adminWithRole("owner");
    const ownerOfTwo = { ...owner, communities: ["raelynn", "other-artist"] };
    for (const action of ALL_ACTIONS) {
      assert.equal(canRunAnalyticsAction(owner, "other-artist", action), false);
      assert.equal(canRunAnalyticsAction(ownerOfTwo, "other-artist", action), false);
    }
  });

  it("lets a super admin run every action in any community", () => {
    const superAdmin: AdminAuthzContext = {
      isSuperAdmin: true,
      communities: [],
      currentCommunityId: "raelynn",
      role: "owner",
    };
    for (const action of ALL_ACTIONS) {
      assert.equal(canRunAnalyticsAction(superAdmin, "other-artist", action), true);
    }
  });
});

describe("analytics server actions use the shared admin guard", () => {
  const guardedActions: Array<{ file: string; action: AnalyticsAction }> = [
    {
      file: "../app/admin/analytics/[communityId]/intelligence/challenge-report.tsx",
      action: "publishChallengeNote",
    },
    { file: "../app/admin/analytics/executive/performance.tsx", action: "setWeeklyGoals" },
    { file: "../components/growth-advisor.tsx", action: "requestAdvisorRanking" },
  ];

  for (const { file, action } of guardedActions) {
    it(`${file} requires the ${action} role before doing anything`, () => {
      const src = readRepo(file);
      assert.match(src, /import \{ ?authorizeAdmin ?\} from "@\/lib\/admin-guard"/);
      assert.ok(
        src.includes(`minRole: ANALYTICS_ACTION_MIN_ROLE.${action}`),
        "action passes its minimum role to authorizeAdmin",
      );
      assert.doesNotMatch(src, /ctx\.communities\.includes\(slug\)/);
    });
  }

  it("keeps the role table in step with the roles the tests describe", () => {
    assert.deepEqual(ANALYTICS_ACTION_MIN_ROLE, {
      publishChallengeNote: "editor",
      setWeeklyGoals: "admin",
      requestAdvisorRanking: "editor",
    });
  });
});
