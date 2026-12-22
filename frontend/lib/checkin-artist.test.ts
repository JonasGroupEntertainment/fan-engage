import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { isActiveArtist, type ArtistReader } from "./checkin-artist.ts";

function reader(
  row: { slug: string } | null,
  error: { message: string } | null = null,
): { db: ArtistReader; filters: Array<[string, unknown]> } {
  const filters: Array<[string, unknown]> = [];
  const query = {
    eq(column: string, value: unknown) {
      filters.push([column, value]);
      return query;
    },
    maybeSingle: async () => ({ data: row, error }),
  };
  return { db: { from: () => ({ select: () => query }) }, filters };
}

describe("check-in artist", () => {
  it("accepts a live artist, looked up by slug and active", async () => {
    const { db, filters } = reader({ slug: "raelynn" });
    assert.equal(await isActiveArtist(db, "raelynn"), true);
    assert.deepEqual(filters, [["slug", "raelynn"], ["active", true]]);
  });

  it("refuses a made-up or inactive artist", async () => {
    assert.equal(await isActiveArtist(reader(null).db, "made-up"), false);
  });

  it("throws when the lookup fails, so no points are given", async () => {
    await assert.rejects(
      isActiveArtist(reader(null, { message: "down" }).db, "raelynn"),
      /artist lookup failed/,
    );
  });

  it("the route checks the artist before recording the check-in", () => {
    const src = readFileSync(
      fileURLToPath(new URL("../app/api/checkin/route.ts", import.meta.url)),
      "utf8",
    );
    const check = src.indexOf("await isActiveArtist(");
    const record = src.indexOf("recordCheckin(user.id");
    assert.ok(check > 0 && record > check);
  });
});
