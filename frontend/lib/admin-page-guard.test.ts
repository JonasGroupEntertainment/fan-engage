import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * A layout and its page render at the same time, so the redirect in
 * app/admin/layout.tsx does not stop a page from loading its data. Every
 * server page under /admin must check access itself, before any read.
 */
const adminDir = fileURLToPath(new URL("../app/admin", import.meta.url));

const GUARD_CALL =
  /await\s+(requireAdminPage|superAdminOnly|authorizeAdmin|getAdminContext)\s*\(/;

function adminPages(): string[] {
  return readdirSync(adminDir, { recursive: true, encoding: "utf8" })
    .filter((file) => file === "page.tsx" || file.endsWith("/page.tsx"))
    .map((file) => join(adminDir, file));
}

function pageBody(src: string): string {
  const start = src.search(/export default (async )?function/);
  assert.notEqual(start, -1, "page has no default export function");
  return src.slice(start);
}

describe("admin pages check access themselves", () => {
  const pages = adminPages();

  it("finds the admin pages", () => {
    assert.ok(pages.length > 40, `found only ${pages.length}`);
  });

  for (const file of pages) {
    const name = relative(adminDir, file);
    const src = readFileSync(file, "utf8");
    // Client pages hold no server data; their API routes are guarded.
    if (/^\s*["']use client["']/.test(src)) continue;

    it(`${name} calls a guard before anything else is awaited`, () => {
      const awaited = [...pageBody(src).matchAll(/await\s+[^;]+/g)]
        .map((match) => match[0])
        // Reading the URL, or which artist the caller is on, loads no page data.
        .filter((call) => !/^await\s+(params\b|searchParams\b|getAdminCommunityId\()/.test(call));
      if (name === "founders/page.tsx") {
        // Its loader returns nothing without an admin context.
        assert.match(src, /const ctx = await getAdminContext\(\);\s*if \(!ctx\) return \[\];/);
        return;
      }
      assert.ok(awaited.length > 0, "page never awaits a guard");
      assert.match(awaited[0], GUARD_CALL);
      if (/getAdminContext/.test(awaited[0])) {
        assert.match(pageBody(src), /if \(!(ctx|adminContext)\b/, "page ignores the guard's answer");
      }
    });
  }

  for (const name of [
    "artists/[slug]/page.tsx",
    "artists/[slug]/predictions/page.tsx",
    "artists/[slug]/events/[id]/match/page.tsx",
    "[slug]/setup/page.tsx",
  ]) {
    it(`${name} is limited to that artist's own team`, () => {
      const src = readFileSync(join(adminDir, name), "utf8");
      assert.match(src, /await requireAdminPage\(slug\)/);
    });
  }
});
