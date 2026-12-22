import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("page speed", () => {
  it("runs the app beside its database (us-west-2), not across the country", () => {
    const config = JSON.parse(read("../vercel.json")) as { regions?: string[] };
    assert.deepEqual(config.regions, ["pdx1"]);
  });

  it("the artist page does not bring back the strip that never had anything to show", () => {
    assert.doesNotMatch(read("../app/artists/[slug]/page.tsx"), /LatestStrip/);
  });
});
