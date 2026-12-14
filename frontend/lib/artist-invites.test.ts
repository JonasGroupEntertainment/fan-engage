import { test } from "node:test";
import assert from "node:assert/strict";
import { level, crewLink, concertLink, placements } from "./artist-invites.ts";
test("one show, four distinct QR sources within the campaign limit", () => {
  const links = placements.map(
    (p) => concertLink("https://example.org/", "raelynn", "a".repeat(38), p)!,
  );
  assert.equal(new Set(links).size, 4);
  for (const link of links) {
    const u = new URL(link);
    assert.equal(u.pathname, "/go/raelynn");
    assert.equal(u.searchParams.get("via"), "qr");
    assert.equal(u.searchParams.get("source"), "concert");
    assert.ok(u.searchParams.get("campaign")!.length <= 48);
  }
  for (const bad of ["", "a".repeat(39), "name&via=x", "a/b", "?"])
    assert.equal(concertLink("", "a", bad, "exit"), null);
});
test("ambassador links encode a single token and do not carry a fan identifier", () => {
  const link = new URL(
    crewLink("https://example.org/", "tour", "test&campaign=spoof"),
  );
  assert.equal(link.searchParams.get("crew"), "test&campaign=spoof");
  assert.equal(link.searchParams.size, 1);
});
test("monthly badge thresholds", () => {
  assert.deepEqual(
    [0, 1, 4, 5, 9, 10, 20].map((n) => level(n).next),
    [1, 5, 5, 10, 10, null, null],
  );
});
