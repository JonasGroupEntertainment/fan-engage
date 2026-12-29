import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isEntryOfChallenge } from "./challenge-winner.ts";

const entry = { post_id: "post-1", fan_id: "fan-1" };

describe("isEntryOfChallenge", () => {
  it("accepts the entry's own post and fan", () => {
    assert.equal(isEntryOfChallenge(entry, "post-1", "fan-1"), true);
  });

  it("refuses an entry that does not exist", () => {
    assert.equal(isEntryOfChallenge(null, "post-1", "fan-1"), false);
    assert.equal(isEntryOfChallenge(undefined, "post-1", "fan-1"), false);
  });

  it("the entry must belong to the post", () => {
    assert.equal(isEntryOfChallenge(entry, "post-2", "fan-1"), false);
  });

  it("the winner must be the fan who made the entry", () => {
    assert.equal(isEntryOfChallenge(entry, "post-1", "fan-2"), false);
  });

  it("refuses a blank post id or fan id even when the entry's own is blank too", () => {
    assert.equal(isEntryOfChallenge({ post_id: "", fan_id: "fan-1" }, "", "fan-1"), false);
    assert.equal(isEntryOfChallenge({ post_id: "post-1", fan_id: "" }, "post-1", ""), false);
    assert.equal(isEntryOfChallenge({ post_id: "", fan_id: "" }, "", ""), false);
  });
});
