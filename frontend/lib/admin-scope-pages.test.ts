import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Source checks for the admin pages and actions that read or change one
 * community's records. The scope rule itself is unit tested in
 * admin-scope.test.ts; these pin that each page and action uses it.
 */
function readRepo(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
}

const NEXT_FUNCTION = /\n(?:export )?(?:default )?(?:async )?function /;

/** One function's source, ending where the next function starts. */
function functionSource(src: string, name: string): string {
  const start = src.search(new RegExp(`(?:export )?(?:default )?(?:async )?function ${name}\\(`));
  assert.notEqual(start, -1, `${name} exists`);
  const rest = src.slice(start + 1);
  const next = rest.search(NEXT_FUNCTION);
  return next === -1 ? rest : rest.slice(0, next);
}

/** Every marker is present, and each one starts after the one before it. */
function assertInOrder(body: string, markers: string[], label: string): void {
  let previous = -1;
  for (const marker of markers) {
    const at = body.indexOf(marker);
    assert.notEqual(at, -1, `${label}: "${marker}" is present`);
    assert.ok(at > previous, `${label}: "${marker}" comes in order`);
    previous = at;
  }
}

function assertScopeCheckedFirst(body: string, name: string): void {
  assertInOrder(body, ['scope.kind === "none"', "createAdminClient()"], name);
}

/** Each statement in `body` that touches `table`, from `.from(` to its `;`. */
function statementsOn(body: string, table: string): string[] {
  return body.match(new RegExp(`\\.from\\("${table}"\\)[^;]*;`, "g")) ?? [];
}

/** A read of `table` wrapped in scopedTo on `column`, with no other read in between. */
function scopedRead(table: string, column: string): RegExp {
  return new RegExp(
    `scopedTo\\(\\s*admin\\s*\\.from\\("${table}"\\)(?:(?!\\.from\\()[^;])*?"${column.replace(".", "\\.")}",\\s*scope,?\\s*\\)`,
  );
}

describe("fan import is a platform super admin action", () => {
  it("the API route asks for a super admin and still needs a target community", () => {
    const src = readRepo("../app/api/admin/import-fans/route.ts");
    assert.equal((src.match(/authorizeAdmin\(/g) ?? []).length, 1);
    assert.match(src, /Choose a community to import into\./);
  });

  it("the API route answers 401 or 403 before it reads the rows or imports", () => {
    const src = readRepo("../app/api/admin/import-fans/route.ts");
    assertInOrder(
      src,
      [
        "const guard = await authorizeAdmin({ superAdminOnly: true });",
        "if (!guard.ok) {",
        "{ status: guardStatus(guard.reason) },",
        "Array.isArray(rows)",
        "createAdminClient()",
      ],
      "import route",
    );
    assert.match(
      src,
      /if \(!guard\.ok\) \{\s*return NextResponse\.json\(\s*\{ error: [^}]*\},\s*\{ status: guardStatus\(guard\.reason\) \},\s*\);\s*\}/,
    );
    assert.equal((src.match(/createAdminClient\(\)/g) ?? []).length, 1);
    assert.equal((src.match(/importFanRows\(/g) ?? []).length, 1);
    assert.match(src, /importFanRows\(createAdminClient\(\)/);
  });

  it("the import guard throws unless the caller is a super admin", () => {
    const src = readRepo("../app/admin/fans/import/actions.ts");
    const guard = functionSource(src, "requireImportAdmin");
    assertInOrder(
      guard,
      [
        "const guard = await authorizeAdmin({ superAdminOnly: true });",
        'if (!guard.ok) throw new Error(guard.reason === "signed_out" ? "Unauthorized" : "Forbidden");',
      ],
      "requireImportAdmin",
    );
    assert.equal((src.match(/authorizeAdmin\(/g) ?? []).length, 1);
  });

  it("both server actions run the import guard before they read or write", () => {
    const src = readRepo("../app/admin/fans/import/actions.ts");
    const firstWork: Array<[name: string, work: string]> = [
      ["listImportCommunitiesAction", "createAdminClient()"],
      ["importFansAction", "importFanRows("],
    ];
    for (const [name, work] of firstWork) {
      const body = functionSource(src, name);
      assertInOrder(body, ["await requireImportAdmin();", work], name);
      assert.ok(body.indexOf("await requireImportAdmin();") < body.indexOf("createAdminClient()"), name);
    }
  });

  it("the import page is behind the super admin page gate", () => {
    const src = readRepo("../app/admin/fans/import/layout.tsx");
    assert.match(src, /import \{ superAdminOnly \} from "@\/lib\/admin-guard"/);
    assert.match(src, /await superAdminOnly\("\/admin\/fans\/import"\)/);
  });

  it("the links to the import page are shown to super admins", () => {
    const fans = readRepo("../app/admin/fans/page.tsx");
    assert.match(fans, /\{ctx\.isSuperAdmin && \(\s*<Link\s+href="\/admin\/fans\/import"/);
    const overview = readRepo("../app/admin/page.tsx");
    assert.match(overview, /href: "\/admin\/fans\/import",[^}]*superAdminOnly: true/);
    assert.match(overview, /\.filter\(\(link\) => platform \|\| !link\.superAdminOnly\)/);
  });
});

describe("promo codes follow the admin's community scope", () => {
  const lib = readRepo("./admin-promo-codes.ts");

  it("the page reads through the scoped loader", () => {
    const src = readRepo("../app/admin/promo-codes/page.tsx");
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /listPromoCodes\(scope\)/);
    assert.match(src, /const scope = adminCommunityScope\(ctx\);/);
    assert.doesNotMatch(src, /createAdminClient/, "page reads through the scoped loader only");
  });

  it("the loader filters codes by their community and counts uses for those codes", () => {
    const body = functionSource(lib, "listPromoCodes");
    assertScopeCheckedFirst(body, "listPromoCodes");
    assert.match(body, scopedRead("promo_codes", "community_id"));
    assert.match(lib, /from\("promo_code_redemptions"\)[\s\S]*?\.in\("promo_code_id", batch\)/);
    assert.equal((lib.match(/\.from\("/g) ?? []).length, 2);
  });

  it("the community field is offered to super admins", () => {
    const src = readRepo("../app/admin/promo-codes/page.tsx");
    assert.match(src, /\{ctx\.isSuperAdmin && \(\s*<div[^>]*>\s*<label[^>]*>Community/);
  });

  it("a new code's community comes from the admin's scope", () => {
    const src = readRepo("../app/account/promo/actions.ts");
    const body = functionSource(src, "createPromoCode");
    assertInOrder(
      body,
      [
        'if (!ctx) throw new Error("Unauthorized");',
        "promoCodeCommunity(adminCommunityScope(ctx), ",
        'if (!communityId) throw new Error("Forbidden");',
        "const guard = await authorizeAdmin(promoCodeRequirement(communityId), ctx);",
        'if (!guard.ok) throw new Error("Forbidden");',
        '.from("promo_codes")',
      ],
      "createPromoCode",
    );
    assert.equal((body.match(/\.from\("/g) ?? []).length, 1, "the insert is the only statement");
    assert.match(body, /\.insert\(\{[^}]*community_id: communityId,/);
  });

  it("switching a code on or off checks the code's own community before the update", () => {
    const src = readRepo("../app/account/promo/actions.ts");
    const body = functionSource(src, "togglePromoCode");
    assertInOrder(
      body,
      [
        'if (!row) throw new Error("Not found");',
        "const guard = await authorizeAdmin(promoCodeRequirement(row.community_id as string));",
        'if (!guard.ok) throw new Error(guard.reason === "signed_out" ? "Unauthorized" : "Forbidden");',
        ".update({ active })",
      ],
      "togglePromoCode",
    );
    assert.equal((body.match(/\.update\(/g) ?? []).length, 1);
  });
});

describe("community moderation follows the admin's community scope", () => {
  const src = readRepo("../app/admin/community/page.tsx");
  const body = functionSource(src, "loadFeed");
  const reads = functionSource(src, "readFeedRows");

  it("the page passes the scope to its loader", () => {
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /loadFeed\(adminCommunityScope\(ctx\)\)/);
  });

  it("posts, comments and entries carry the community filter", () => {
    assertScopeCheckedFirst(body, "loadFeed");
    assert.match(body, /await readFeedRows\(admin, scope\)/);
    assert.match(reads, scopedRead("community_posts", "artist_slug"));
    assert.match(reads, scopedRead("community_comments", "community_posts.artist_slug"));
    assert.match(reads, scopedRead("community_challenge_entries", "community_posts.artist_slug"));
    assert.equal((reads.match(/community_posts!inner\(artist_slug\)/g) ?? []).length, 2);
    assert.equal((src.match(/\.from\("/g) ?? []).length, 3);
  });

  it("names are read for the fans in the feed", () => {
    assert.match(body, /loadFanFirstNames\(admin, \[/);
    const names = readRepo("./admin-fan-names.ts");
    assert.match(names, /\.from\("fans"\)\s*\.select\("id,first_name"\)\s*\.in\("id", batch\)/);
    assert.equal((names.match(/\.from\("/g) ?? []).length, 1);
  });

  it("each moderation action checks the community that owns the row", () => {
    const actions = readRepo("../app/admin/community/actions.ts");
    const checks: Array<[action: string, table: string]> = [
      ["adminDeletePostAction", "community_posts"],
      ["adminTogglePinAction", "community_posts"],
      ["adminDeleteCommentAction", "community_comments"],
      ["adminDeleteEntryAction", "community_challenge_entries"],
    ];
    for (const [action, table] of checks) {
      const actionBody = functionSource(actions, action);
      assertInOrder(actionBody, [`requireRowEditor("${table}"`, "createAdminClient()"], action);
    }
  });
});

describe("platform analytics is the super admin view", () => {
  const src = readRepo("../app/admin/analytics/page.tsx");
  const body = functionSource(src, "AdminAnalyticsPage");

  it("a community's team is sent to its own analytics page", () => {
    assert.match(body, /const scope = adminCommunityScope\(await requireAdminPage\(\)\);/);
    assert.match(
      body,
      /if \(scope\.kind === "community"\) redirect\(`\/admin\/analytics\/\$\{scope\.communityId\}`\);/,
    );
  });

  it("only the every-community scope loads the platform totals", () => {
    assert.match(body, /if \(scope\.kind !== "all"\) redirect\("\/admin"\);/);
    assertInOrder(body, ['if (scope.kind !== "all") redirect("/admin");', "loadAnalytics()"], "analytics page");
  });

  it("the community analytics page is for that community's admins", () => {
    const page = readRepo("../app/admin/analytics/[communityId]/page.tsx");
    assert.match(page, /!ctx\.isSuperAdmin &&\s*!ctx\.communities\.includes\(communityId\)/);
  });
});

describe("challenges follow the admin's community scope", () => {
  const src = readRepo("../app/admin/challenges/page.tsx");
  const body = functionSource(src, "load");

  it("the page passes the scope to its loader", () => {
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /load\(adminCommunityScope\(ctx\)\)/);
  });

  it("challenges carry the community filter and entries follow the challenges", () => {
    assertScopeCheckedFirst(body, "load");
    assert.match(body, scopedRead("community_posts", "artist_slug"));
    assert.match(body, /from\("community_challenge_entries"\)[\s\S]*?\.in\("post_id", ids\)/);
    assert.match(body, /from\("campaign_items"\)[\s\S]*?\.in\("ref_id", ids\)/);
    assert.match(body, /loadFanFirstNames\(\s*admin,/);
    assert.equal((src.match(/\.from\("/g) ?? []).length, 3);
  });

  it("picking a winner checks the entry against the post and the fan before anything is written", () => {
    const actions = readRepo("../app/admin/challenges/actions.ts");
    const action = functionSource(actions, "pickWinnerAction");
    assert.match(
      action,
      /\.from\("community_challenge_entries"\)\s*\.select\("post_id, fan_id"\)\s*\.eq\("id", entryId\)\s*\.maybeSingle\(\)/,
    );
    const entryCheck = "if (entryError || !isEntryOfChallenge(entry, postId, fanId)) return;";
    for (const write of [".insert(", "awardPoints(", "createNotification("]) {
      assertInOrder(action, [entryCheck, write], `entry check before ${write}`);
    }
  });

  it("picking a winner needs an admin of the post's community before anything is written", () => {
    const actions = readRepo("../app/admin/challenges/actions.ts");
    const action = functionSource(actions, "pickWinnerAction");
    const guard = 'const guard = await authorizeAdmin({ communityId: owner.artist_slug as string, minRole: "admin" });';
    for (const write of [".insert(", "awardPoints(", "createNotification("]) {
      assertInOrder(
        action,
        ["if (!owner?.artist_slug) return;", guard, "if (!guard.ok) return;", '.from("community_challenge_entries")', write],
        `caller check before ${write}`,
      );
    }
  });
});

describe("campaigns and offers follow the admin's community scope", () => {
  it("the campaigns page passes the scope to its loader", () => {
    const src = readRepo("../app/admin/campaigns/page.tsx");
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /loadCampaigns\(adminCommunityScope\(ctx\)\)/);
    const body = functionSource(src, "loadCampaigns");
    assertScopeCheckedFirst(body, "loadCampaigns");
    assert.match(body, scopedRead("campaigns", "artist_slug"));
    assert.match(body, /from\("campaign_items"\)[\s\S]*?\.in\("campaign_id", ids\)/);
    assert.equal((src.match(/\.from\("/g) ?? []).length, 2);
  });

  it("the campaign builder offers the artists in the admin's scope", () => {
    const src = readRepo("../app/admin/campaigns/new/page.tsx");
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /artistsInScope\(await listArtistsFromDb\(\), adminCommunityScope\(ctx\)\)/);
  });

  it("campaign actions check the artist's community before they write", () => {
    const src = readRepo("../app/admin/campaigns/actions.ts");
    const create = functionSource(src, "createAndPublishCampaign");
    assertInOrder(
      create,
      ["await assertAdmin({ communityId: artistSlug, minRole: CAMPAIGN_ROLE })", ".insert("],
      "create",
    );
    const end = functionSource(src, "deactivateCampaignAction");
    assertInOrder(
      end,
      ["await assertAdmin({ communityId: campaign.artist_slug as string, minRole: CAMPAIGN_ROLE })", ".update("],
      "ending",
    );
  });

  it("the offers page passes the scope to its loader", () => {
    const src = readRepo("../app/admin/offers/page.tsx");
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /listOffers\(adminCommunityScope\(ctx\)\)/);
    const body = functionSource(src, "listOffers");
    assertScopeCheckedFirst(body, "listOffers");
    assert.match(body, scopedRead("offers", "community_id"));
    assert.equal((src.match(/\.from\("/g) ?? []).length, 1);
  });

  it("offer actions check the offer's community before they write", () => {
    const src = readRepo("../app/admin/offers/actions.ts");
    const create = functionSource(src, "createOfferAction");
    assertInOrder(create, ["await requireCommunityAdmin(null)", ".insert("], "create");
    const toggle = functionSource(src, "toggleOfferActiveAction");
    assertInOrder(
      toggle,
      ["await requireCommunityAdmin(offer.community_id as string)", ".update("],
      "toggle",
    );
  });
});

describe("redemption actions", () => {
  const src = readRepo("../app/admin/redemptions/actions.ts");

  it("the guard needs editor or above in the redemption's own community", () => {
    assert.match(src, /const REDEMPTION_ROLE = "editor" as const;/);
    const guard = functionSource(src, "guardRedemption");
    assert.match(guard, /\.from\("reward_redemptions"\)\s*\.select\("community_id"\)\s*\.eq\("id", redemptionId\)/);
    assertInOrder(
      guard,
      [
        "const guard = await authorizeAdmin({ communityId, minRole: REDEMPTION_ROLE });",
        "if (!guard.ok || !communityId) return null;",
        "return { ctx: guard.ctx, communityId };",
      ],
      "guardRedemption",
    );
  });

  it("both actions return not found when the guard gives nothing, before they write", () => {
    for (const name of ["markFulfilledAction", "cancelRedemptionAction"]) {
      assertInOrder(
        functionSource(src, name),
        [
          "const guarded = await guardRedemption(redemptionId);",
          "if (!guarded) return { error: REDEMPTION_NOT_FOUND };",
          "createAdminClient()",
        ],
        name,
      );
    }
  });

  it("fulfil updates a pending redemption inside the community", () => {
    const body = functionSource(src, "markFulfilledAction");
    assert.match(
      body,
      /\.eq\("id", redemptionId\)\s*\.eq\("community_id", guarded\.communityId\)\s*\.eq\("status", "pending"\)\s*\.select\("id, fan_id"\)/,
    );
    assert.equal((body.match(/\.update\(/g) ?? []).length, 1);
  });

  it("fulfil reports when no pending redemption matched", () => {
    const body = functionSource(src, "markFulfilledAction");
    assertInOrder(
      body,
      ['.eq("status", "pending")', "const fulfilled = rows?.[0];", "if (!fulfilled) return { error: REDEMPTION_NOT_FOUND };"],
      "markFulfilledAction",
    );
  });

  it("the notice is sent after the update returns a row", () => {
    const body = functionSource(src, "markFulfilledAction");
    assertInOrder(
      body,
      ["if (!fulfilled) return { error: REDEMPTION_NOT_FOUND };", "await notifyFulfilled("],
      "markFulfilledAction",
    );
    assert.match(body, /fanId: fulfilled\.fan_id/);
    const notify = functionSource(src, "notifyFulfilled");
    assert.match(notify, /\.eq\("id", redemption\.id\)\s*\.eq\("community_id", redemption\.communityId\)/);
  });

  it("the other copy of fulfil also updates only a pending redemption", () => {
    const body = functionSource(readRepo("../app/admin/rewards/actions.ts"), "markFulfilledAction");
    assert.match(body, /\.eq\("id", redemptionId\)\s*\.eq\("status", "pending"\);/);
  });

  it("the page shows the fulfil and refund controls to editors and above", () => {
    const page = readRepo("../app/admin/redemptions/page.tsx");
    assert.match(page, /const canChange = canAdminCommunity\(ctx, ctx\.currentCommunityId, "editor"\);/);
    assert.match(page, /\{canChange && \(\s*<RedemptionAction/);
    assert.equal((page.match(/<RedemptionAction/g) ?? []).length, 1);
    assert.match(page, /\{!canChange && \(\s*<p[^>]*>\s*Your role can view redemptions but cannot change them\./);
  });
});

describe("post drafts work in the admin's community", () => {
  const page = readRepo("../app/admin/post-drafts/page.tsx");
  const src = readRepo("../app/admin/post-drafts/actions.ts");

  it("the page takes its community from the admin context and names it in the heading", () => {
    assert.match(page, /const ctx = await requireAdminPage\(\);/);
    assert.match(page, /const communityId = adminWorkingCommunityId\(ctx\);/);
    assert.match(page, /if \(!communityId\) redirect\("\/admin"\);/);
    assert.match(page, /Working on\{" "\}\s*<span[^>]*>\s*\/\{communityId\}\s*<\/span>/);
  });

  it("every read on the page carries the community filter", () => {
    const reads = statementsOn(page, "artist_post_drafts");
    assert.equal(reads.length, 2);
    assert.equal((page.match(/\.from\("/g) ?? []).length, 2, "every read is checked here");
    for (const read of reads) assert.match(read, /\.eq\("artist_slug", communityId\)/);
  });

  it("the page shows generate, publish and discard to editors and above", () => {
    assert.match(page, /const canEdit = canAdminCommunity\(ctx, communityId, "editor"\);/);
    assert.match(page, /\{canEdit \? \(\s*<form action=\{generateAction\}>/);
    assert.match(page, /\{canEdit && \(\s*<form\s+action=\{publishAction\}/);
    assert.match(page, /\{canEdit && \(\s*<form action=\{discardAction\}>/);
    for (const action of ["generateAction", "publishAction", "discardAction"]) {
      assert.equal((page.match(new RegExp(`action=\\{${action}\\}`, "g")) ?? []).length, 1, action);
    }
    assert.match(page, /<PendingDraftCard key=\{d\.id\} draft=\{d\} canEdit=\{canEdit\} \/>/);
    assert.match(page, /Your role can view post drafts but cannot change them\./);
  });

  it("the action guard needs editor or above in the current community", () => {
    assertInOrder(
      functionSource(src, "requireAdminCommunity"),
      [
        'if (!ctx) redirect("/login");',
        'const communityId = ctx.currentCommunityId ?? "";',
        'if (!communityId) redirect("/admin");',
        'const guard = await authorizeAdmin({ communityId, minRole: "editor" }, ctx);',
        'if (!guard.ok) throw new Error("Forbidden");',
        "return { communityId, userId: ctx.user.id };",
      ],
      "requireAdminCommunity",
    );
  });

  it("every action runs the guard before it reads or writes", () => {
    for (const name of ["generateAction", "publishAction", "discardAction"]) {
      assertInOrder(functionSource(src, name), ["await requireAdminCommunity();", "createAdminClient()"], name);
    }
  });

  it("generate reads its context from the community and saves the draft to it", () => {
    const body = functionSource(src, "generateAction");
    const reads: Array<[table: string, filter: RegExp]> = [
      ["artist_events", /\.eq\("artist_slug", communityId\)/],
      ["community_posts", /\.eq\("artist_slug", communityId\)/],
      ["community_comments", /community_posts!inner\(artist_slug\)"\)\s*\.eq\("community_posts\.artist_slug", communityId\)/],
      ["artists", /\.eq\("slug", communityId\)/],
    ];
    for (const [table, filter] of reads) {
      const found = body.match(new RegExp(`\\.from\\("${table}"\\)(?:(?!\\.from\\()[\\s\\S])*?(?:\\.limit\\(\\d+\\)|\\.maybeSingle\\(\\))`, "g")) ?? [];
      assert.equal(found.length, 1, `one read of ${table}`);
      assert.match(found[0], filter, table);
    }
    assert.match(body, /const context: DraftContext = \{\s*artist_slug: communityId,/);
    assert.match(body, /\.from\("artist_post_drafts"\)\.insert\(\{\s*artist_slug: communityId,/);
    assert.equal((body.match(/\.from\("/g) ?? []).length, 5, "every statement is checked here");
  });

  it("publish claims the pending draft, then creates the post in the community", () => {
    const claim = functionSource(src, "claimPendingDraft");
    assert.match(
      claim,
      /\.update\(\{ status: "published",[^}]*\}\)\s*\.eq\("id", draftId\)\s*\.eq\("artist_slug", communityId\)\s*\.eq\("status", "pending"\)\s*\.select\(/,
    );
    assert.match(claim, /return \(\(data \?\? \[\]\)\[0\] as DraftContent \| undefined\) \?\? null;/);
    assert.equal((claim.match(/\.from\("/g) ?? []).length, 1);

    const body = functionSource(src, "publishAction");
    assertInOrder(
      body,
      [
        "const draft = await claimPendingDraft(admin, draftId, communityId, userId);",
        "if (!draft) return;",
        '.from("community_posts")',
      ],
      "publishAction",
    );
    assert.match(body, /\.from\("community_posts"\)\s*\.insert\(\{\s*artist_slug: communityId,/);
    const linked = statementsOn(body, "artist_post_drafts");
    assert.equal(linked.length, 1);
    assert.match(linked[0], /\.eq\("id", draftId\)\s*\.eq\("artist_slug", communityId\);/);
    assert.equal((body.match(/\.from\("/g) ?? []).length, 2, "every statement is checked here");
  });

  it("a claim with no post is returned to pending inside the community", () => {
    const release = functionSource(src, "releaseDraftClaim");
    const statements = statementsOn(release, "artist_post_drafts");
    assert.equal(statements.length, 1);
    assert.match(
      statements[0],
      /\.eq\("id", draftId\)\s*\.eq\("artist_slug", communityId\)\s*\.eq\("status", "published"\)\s*\.is\("published_post_id", null\);/,
    );
    const body = functionSource(src, "publishAction");
    assert.match(body, /if \(!post\) \{\s*await releaseDraftClaim\(admin, draftId, communityId\);\s*return;/);
  });

  it("discard updates the draft inside the community", () => {
    const body = functionSource(src, "discardAction");
    const statements = statementsOn(body, "artist_post_drafts");
    assert.equal(statements.length, 1);
    assert.equal((body.match(/\.from\("/g) ?? []).length, 1, "every statement is checked here");
    assert.match(statements[0], /\.eq\("id", draftId\)\s*\.eq\("artist_slug", communityId\);/);
  });
});

describe("segments are for super admins, on their working community", () => {
  const page = readRepo("../app/admin/segments/page.tsx");
  const src = readRepo("../app/admin/segments/actions.ts");

  it("the page is behind the super admin page gate", () => {
    assert.match(page, /import \{ superAdminOnly \} from "@\/lib\/admin-guard"/);
    assertInOrder(
      page,
      [
        'const ctx = await superAdminOnly("/admin/segments");',
        "const communityId = adminWorkingCommunityId(ctx);",
        'if (!communityId) redirect("/admin");',
        "createAdminClient()",
      ],
      "segments page",
    );
  });

  it("the page reads the working community's segments and names it in the heading", () => {
    const reads = statementsOn(page, "audience_segments");
    assert.equal(reads.length, 1);
    assert.equal((page.match(/\.from\("/g) ?? []).length, 1, "every read is checked here");
    assert.match(reads[0], /\.eq\("artist_slug", communityId\)/);
    assert.match(page, /Working on\{" "\}\s*<span[^>]*>\s*\/\{communityId\}\s*<\/span>/);
  });

  it("the action guard asks for a super admin and a working community", () => {
    assertInOrder(
      functionSource(src, "requireAdminCommunity"),
      [
        "const guard = await authorizeAdmin({ superAdminOnly: true });",
        'if (!guard.ok && guard.reason === "signed_out") redirect("/login");',
        'if (!guard.ok) throw new Error("Forbidden");',
        'const communityId = guard.ctx.currentCommunityId ?? "";',
        'if (!communityId) redirect("/admin");',
        "return { communityId, userId: guard.ctx.user.id };",
      ],
      "requireAdminCommunity",
    );
    assert.equal((src.match(/authorizeAdmin\(/g) ?? []).length, 1);
  });

  it("every action runs the guard before it evaluates, reads or writes", () => {
    const firstWork: Array<[name: string, work: string]> = [
      ["createSegmentAction", "generateSegmentFilter("],
      ["refreshSegmentAction", "createAdminClient()"],
      ["deleteSegmentAction", "createAdminClient()"],
    ];
    for (const [name, work] of firstWork) {
      assertInOrder(functionSource(src, name), ["await requireAdminCommunity();", work], name);
    }
  });

  it("create evaluates and saves the segment for the working community", () => {
    const body = functionSource(src, "createSegmentAction");
    assert.match(body, /await evaluateSegment\(filter, communityId\);/);
    assert.equal((body.match(/evaluateSegment\(/g) ?? []).length, 1);
    assert.match(body, /\.from\("audience_segments"\)\.insert\(\{\s*artist_slug: communityId,/);
    assert.equal((body.match(/\.from\("/g) ?? []).length, 1, "every statement is checked here");
  });

  it("refresh reads, evaluates and updates the segment inside the working community", () => {
    const body = functionSource(src, "refreshSegmentAction");
    const statements = statementsOn(body, "audience_segments");
    assert.equal(statements.length, 2);
    assert.equal((body.match(/\.from\("/g) ?? []).length, 2, "every statement is checked here");
    assert.match(statements[0], /\.eq\("id", segmentId\)\s*\.eq\("artist_slug", communityId\)\s*\.maybeSingle\(\);/);
    assert.match(statements[1], /\.eq\("id", segmentId\)\s*\.eq\("artist_slug", communityId\);/);
    assert.match(body, /await evaluateSegment\(seg\.filter_json as SegmentFilter, communityId\);/);
    assert.equal((body.match(/evaluateSegment\(/g) ?? []).length, 1);
  });

  it("delete removes the segment inside the working community", () => {
    const body = functionSource(src, "deleteSegmentAction");
    const statements = statementsOn(body, "audience_segments");
    assert.equal(statements.length, 1);
    assert.equal((body.match(/\.from\("/g) ?? []).length, 1, "every statement is checked here");
    assert.match(statements[0], /\.delete\(\)\s*\.eq\("id", segmentId\)\s*\.eq\("artist_slug", communityId\);/);
  });
});

describe("the artist list follows the admin's community scope", () => {
  it("the page passes the scope to the loader", () => {
    const src = readRepo("../app/admin/artists/page.tsx");
    assert.match(src, /const ctx = await requireAdminPage\(\);/);
    assert.match(src, /listArtistsForAdmin\(adminCommunityScope\(ctx\)\)/);
  });

  it("artists, event counts and follower counts carry the community filter", () => {
    const body = functionSource(readRepo("./data/artists.ts"), "listArtistsForAdmin");
    assertScopeCheckedFirst(body, "listArtistsForAdmin");
    assert.match(body, scopedRead("artists", "slug"));
    assert.match(body, scopedRead("artist_events", "artist_slug"));
    assert.match(body, scopedRead("fan_artist_following", "artist_slug"));
    assert.equal((body.match(/\.from\("/g) ?? []).length, 3);
  });
});

