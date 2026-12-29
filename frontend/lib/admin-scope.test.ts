import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  adminCommunityScope,
  adminWorkingCommunityId,
  artistsInScope,
  pickActiveCommunity,
  scopedTo,
  type AdminScopeContext,
} from "./admin-scope.ts";

function readRepo(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
}

const superAdmin: AdminScopeContext = {
  isSuperAdmin: true,
  communities: [],
  currentCommunityId: "raelynn",
};
const oneCommunity: AdminScopeContext = {
  isSuperAdmin: false,
  communities: ["raelynn"],
  currentCommunityId: "raelynn",
};
const twoCommunities: AdminScopeContext = {
  isSuperAdmin: false,
  communities: ["raelynn", "dan-marshall"],
  currentCommunityId: "dan-marshall",
};

describe("adminCommunityScope", () => {
  it("gives a super admin every community", () => {
    assert.deepEqual(adminCommunityScope(superAdmin), { kind: "all" });
    assert.deepEqual(adminCommunityScope({ ...superAdmin, currentCommunityId: null }), { kind: "all" });
  });

  it("gives a single-community admin that community", () => {
    assert.deepEqual(adminCommunityScope(oneCommunity), { kind: "community", communityId: "raelynn" });
  });

  it("gives an admin of two communities the one they are working in", () => {
    assert.deepEqual(adminCommunityScope(twoCommunities), {
      kind: "community",
      communityId: "dan-marshall",
    });
    assert.deepEqual(adminCommunityScope({ ...twoCommunities, currentCommunityId: "raelynn" }), {
      kind: "community",
      communityId: "raelynn",
    });
  });

  it("gives nothing without an admin context", () => {
    assert.deepEqual(adminCommunityScope(null), { kind: "none" });
    assert.deepEqual(adminCommunityScope(undefined), { kind: "none" });
  });

  it("gives nothing when the current community is not set", () => {
    assert.deepEqual(adminCommunityScope({ ...oneCommunity, currentCommunityId: null }), { kind: "none" });
    assert.deepEqual(adminCommunityScope({ ...oneCommunity, currentCommunityId: "" }), { kind: "none" });
  });

  it("gives nothing when the current community is not one of the admin's own", () => {
    assert.deepEqual(adminCommunityScope({ ...oneCommunity, currentCommunityId: "dan-marshall" }), {
      kind: "none",
    });
    assert.deepEqual(adminCommunityScope({ ...oneCommunity, communities: [] }), { kind: "none" });
    assert.deepEqual(adminCommunityScope({ ...oneCommunity, currentCommunityId: "*" }), { kind: "none" });
  });
});

describe("adminWorkingCommunityId", () => {
  it("gives a super admin the community they have selected", () => {
    assert.equal(adminWorkingCommunityId(superAdmin), "raelynn");
    assert.equal(adminWorkingCommunityId({ ...superAdmin, currentCommunityId: "dan-marshall" }), "dan-marshall");
  });

  it("gives a super admin nothing when the current community is null or empty", () => {
    assert.equal(adminWorkingCommunityId({ ...superAdmin, currentCommunityId: null }), null);
    assert.equal(adminWorkingCommunityId({ ...superAdmin, currentCommunityId: "" }), null);
  });

  it("gives a community's team the community they are working in", () => {
    assert.equal(adminWorkingCommunityId(oneCommunity), "raelynn");
    assert.equal(adminWorkingCommunityId(twoCommunities), "dan-marshall");
  });

  it("gives nothing when the current community is not one of the admin's own", () => {
    assert.equal(adminWorkingCommunityId({ ...oneCommunity, currentCommunityId: "dan-marshall" }), null);
    assert.equal(adminWorkingCommunityId({ ...oneCommunity, currentCommunityId: null }), null);
    assert.equal(adminWorkingCommunityId({ ...oneCommunity, communities: [] }), null);
  });

  it("gives nothing without an admin context", () => {
    assert.equal(adminWorkingCommunityId(null), null);
    assert.equal(adminWorkingCommunityId(undefined), null);
  });
});

describe("artistsInScope", () => {
  const artists = [{ slug: "raelynn" }, { slug: "dan-marshall" }];

  it("offers every artist to a super admin", () => {
    assert.deepEqual(artistsInScope(artists, { kind: "all" }), artists);
  });

  it("offers a community's team its own artist", () => {
    assert.deepEqual(artistsInScope(artists, { kind: "community", communityId: "dan-marshall" }), [
      { slug: "dan-marshall" },
    ]);
  });

  it("offers nothing for an empty or unknown scope", () => {
    assert.deepEqual(artistsInScope(artists, { kind: "none" }), []);
    assert.deepEqual(artistsInScope(artists, { kind: "community", communityId: "" }), []);
    assert.deepEqual(artistsInScope(artists, {} as never), []);
  });

  it("does not change the list it was given", () => {
    const copy = artistsInScope(artists, { kind: "all" });
    assert.notEqual(copy, artists);
    assert.equal(artists.length, 2);
  });
});

describe("pickActiveCommunity", () => {
  it("keeps a saved choice that is one of the admin's communities", () => {
    assert.equal(pickActiveCommunity(["raelynn", "dan-marshall"], "dan-marshall"), "dan-marshall");
  });

  it("falls back to the first community for any other saved choice", () => {
    assert.equal(pickActiveCommunity(["raelynn", "dan-marshall"], "someone-else"), "raelynn");
    assert.equal(pickActiveCommunity(["raelynn", "dan-marshall"], null), "raelynn");
    assert.equal(pickActiveCommunity(["raelynn", "dan-marshall"], undefined), "raelynn");
    assert.equal(pickActiveCommunity(["raelynn"], "*"), "raelynn");
  });

  it("returns null when the admin has no community", () => {
    assert.equal(pickActiveCommunity([], "raelynn"), null);
  });
});

describe("scopedTo", () => {
  function recorder(calls: Array<[string, string]> = []) {
    return {
      calls,
      eq(column: string, value: string) {
        return recorder([...calls, [column, value]]);
      },
    };
  }

  it("adds the community filter for a community scope", () => {
    const query = scopedTo(recorder(), "community_id", { kind: "community", communityId: "raelynn" });
    assert.deepEqual(query.calls, [["community_id", "raelynn"]]);
  });

  it("leaves the query as it is for every community", () => {
    assert.deepEqual(scopedTo(recorder(), "community_id", { kind: "all" }).calls, []);
  });

  it("refuses a scope it does not know instead of reading everything", () => {
    const unknownScopes = [{ kind: "none" }, { kind: "community" }, { kind: "community", communityId: "" }, {}];
    for (const scope of unknownScopes) {
      assert.throws(() => scopedTo(recorder(), "community_id", scope as never), /unknown admin scope/);
    }
  });
});

describe("admin fans and applications use the admin's community scope", () => {
  const fansLib = readRepo("./admin-fans.ts");
  const applicationsLib = readRepo("./data/applications.ts");

  it("the active community of a multi-community admin comes from their own list", () => {
    const src = readRepo("./admin.ts");
    assert.match(src, /pickActiveCommunity\(\s*communities,/);
  });

  for (const page of ["../app/admin/fans/page.tsx", "../app/admin/fans/[id]/page.tsx", "../app/admin/applications/page.tsx"]) {
    it(`${page} passes the scope to its loader`, () => {
      const src = readRepo(page);
      assert.match(src, /const ctx = await requireAdminPage\(\);/);
      assert.match(src, /adminCommunityScope\(ctx\)/);
      assert.doesNotMatch(src, /createAdminClient/, "page reads through the scoped loaders only");
    });
  }

  it("every fan loader returns nothing for an empty scope before it reads", () => {
    for (const name of ["listTopFans", "loadFanDetail"]) {
      const body = fansLib.slice(fansLib.indexOf(`export async function ${name}`));
      const guard = body.indexOf('scope.kind === "none"');
      const firstRead = body.indexOf("createAdminClient()");
      assert.ok(guard !== -1 && firstRead !== -1, `${name} has a guard and a read`);
      assert.ok(guard < firstRead, `${name} checks the scope first`);
    }
  });

  it("the fan list for one community reads that community's memberships", () => {
    assert.match(fansLib, /from\("fan_community_memberships"\)[\s\S]*?\.eq\("community_id", communityId\)/);
  });

  it("a fan opened by id must be a member of the admin's community", () => {
    assert.match(fansLib, /loadMembership\(admin, id, scope\.communityId\)/);
    assert.match(fansLib, /if \(!membership\) return null;/);
  });

  it("every per-fan read on the detail page carries the community filter", () => {
    const filters: Array<[table: string, column: string]> = [
      ["points_ledger", "community_id"],
      ["fan_badges", "community_id"],
      ["referrals", "community_id"],
      ["community_posts", "artist_slug"],
      ["community_comments", "community_posts.artist_slug"],
      ["community_challenge_entries", "community_posts.artist_slug"],
    ];
    for (const [table, column] of filters) {
      const pattern = new RegExp(
        `scopedTo\\(\\s*admin\\s*\\.from\\("${table}"\\)[^;]*?"${column.replace(".", "\\.")}",\\s*scope,?\\s*\\)`,
      );
      assert.match(fansLib, pattern, table);
    }
    assert.equal((fansLib.match(/community_posts!inner\(artist_slug\)/g) ?? []).length, 2);
    const reads = (fansLib.match(/\.from\("/g) ?? []).length;
    // fans and the membership (list and detail each), and the six filtered reads.
    assert.equal(reads, 10);
  });

  it("a team sees the points and tier the fan holds in its own community", () => {
    assert.match(fansLib, /\{ \.\.\.profile, \.\.\.membership \}/);
    assert.match(fansLib, /if \(scope\.kind !== "all"\) throw new Error\("listTopFans: unknown admin scope"\)/);
  });

  it("applications are read through the scope, by the artist they became", () => {
    for (const name of ["listApplications", "getApplication"]) {
      const start = applicationsLib.indexOf(`export async function ${name}`);
      assert.notEqual(start, -1, `${name} exists`);
      const next = applicationsLib.indexOf("export async function", start + 1);
      const body = applicationsLib.slice(start, next === -1 ? undefined : next);
      const guard = body.indexOf('scope.kind === "none"');
      const firstRead = body.indexOf("createAdminClient()");
      assert.ok(guard !== -1 && guard < firstRead, `${name} checks the scope first`);
      assert.match(body, /scopedTo\([\s\S]*?"approved_slug",\s*scope,?\s*\)/);
    }
  });

  it("application decisions stay with super admins", () => {
    const src = readRepo("../app/admin/applications/review-actions.ts");
    assert.equal((src.match(/authorizeAdmin\(\{ superAdminOnly: true \}\)/g) ?? []).length, 2);
  });

  it("changing a fan's standing stays with super admins", () => {
    const src = readRepo("../app/admin/community/actions.ts");
    const body = src.slice(src.indexOf("export async function adminSuspendFanAction"));
    assert.match(body.slice(0, 400), /await assertAdmin\(\{ superAdminOnly: true \}\);/);
  });
});
