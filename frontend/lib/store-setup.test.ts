import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isDatabaseUpdatePending } from "./store-setup.ts";

describe("isDatabaseUpdatePending", () => {
  it("recognises a column or function the database does not have yet", () => {
    for (const code of ["42703", "42883", "PGRST202", "PGRST204"]) {
      assert.equal(isDatabaseUpdatePending({ code }), true, code);
    }
  });

  it("treats every other failure as an ordinary error", () => {
    for (const error of [null, undefined, {}, { code: "" }, { code: "P0001" }, { code: "23505" }, { code: 42703 }, { message: "column does not exist" }]) {
      assert.equal(isDatabaseUpdatePending(error), false, JSON.stringify(error));
    }
  });
});
