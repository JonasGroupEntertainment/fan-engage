import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Stripe from "stripe";
import { isSessionRejected } from "./store-stripe-errors.ts";

const { errors } = Stripe;

describe("isSessionRejected", () => {
  it("is true when the provider refused the request, so no session exists", () => {
    for (const error of [
      new errors.StripeInvalidRequestError({ message: "bad parameter" }),
      new errors.StripeAuthenticationError({ message: "bad key" }),
      new errors.StripePermissionError({ message: "not allowed" }),
    ]) {
      assert.equal(isSessionRejected(error), true, error.type);
    }
  });

  it("is false when a session may exist or the outcome is unknown", () => {
    for (const error of [
      new errors.StripeConnectionError({ message: "socket closed" }),
      new errors.StripeAPIError({ message: "server error" }),
      new errors.StripeIdempotencyError({ message: "key reused" }),
      new errors.StripeRateLimitError({ message: "slow down" }),
      new errors.StripeError({ message: "unclassified" }),
      new Error("timeout"),
      "timeout",
      null,
      undefined,
    ]) {
      assert.equal(isSessionRejected(error), false, String(error));
    }
  });
});
