import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_COMMUNITIES_CODE, promoCodeCommunity } from "./promo-code-community.ts";

describe("promoCodeCommunity", () => {
  it("lets a super admin choose the community, or every community when left blank", () => {
    assert.equal(promoCodeCommunity({ kind: "all" }, "dan-marshall"), "dan-marshall");
    assert.equal(promoCodeCommunity({ kind: "all" }, "  raelynn  "), "raelynn");
    assert.equal(promoCodeCommunity({ kind: "all" }, ""), ALL_COMMUNITIES_CODE);
    assert.equal(promoCodeCommunity({ kind: "all" }, null), ALL_COMMUNITIES_CODE);
    assert.equal(promoCodeCommunity({ kind: "all" }, undefined), ALL_COMMUNITIES_CODE);
  });

  it("a community's team creates codes for its own community", () => {
    const scope = { kind: "community", communityId: "raelynn" } as const;
    assert.equal(promoCodeCommunity(scope, ""), "raelynn");
    assert.equal(promoCodeCommunity(scope, "raelynn"), "raelynn");
    assert.equal(promoCodeCommunity(scope, "dan-marshall"), "raelynn");
    assert.equal(promoCodeCommunity(scope, ALL_COMMUNITIES_CODE), "raelynn");
  });

  it("gives no community for an empty or unknown scope", () => {
    assert.equal(promoCodeCommunity({ kind: "none" }, "raelynn"), null);
    assert.equal(promoCodeCommunity({ kind: "community", communityId: "" }, "raelynn"), null);
    assert.equal(promoCodeCommunity({} as never, "raelynn"), null);
  });
});
