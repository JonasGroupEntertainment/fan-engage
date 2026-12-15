import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ageBlock,
  startCheckout,
  type CheckoutSteps,
} from "./store-checkout.ts";

const NOW = new Date("2026-12-15T12:00:00Z");

describe("ageBlock", () => {
  it("lets a buyer who is 18 or older continue", () => {
    assert.equal(ageBlock("2008-12-15", NOW), null);
    assert.equal(ageBlock("1990-01-01", NOW), null);
  });

  it("stops a buyer who is under 18", () => {
    assert.equal(ageBlock("2008-12-16", NOW), "adult");
    assert.equal(ageBlock("2012-06-01", NOW), "adult");
  });

  it("asks for a date of birth when the age cannot be established", () => {
    for (const stored of [
      null,
      undefined,
      "",
      "not-a-date",
      "2001-02-30",
      20080101,
      {},
    ]) {
      assert.equal(ageBlock(stored, NOW), "birthdate");
    }
  });
});

type Failures = Partial<Record<keyof CheckoutSteps, boolean>>;

function setup(
  failures: Failures = {},
  url: string | null = "https://pay.test/cs_1",
) {
  const calls: string[] = [];
  const reports: string[] = [];
  const step = (name: keyof CheckoutSteps, detail = "") => {
    calls.push(detail ? name + ":" + detail : name);
    if (failures[name]) throw new Error(name + " failed");
  };
  const steps: CheckoutSteps = {
    createSession: async () => {
      step("createSession");
      return { id: "cs_1", url };
    },
    bindSession: async (sessionId) => step("bindSession", sessionId),
    expireSession: async (sessionId) => step("expireSession", sessionId),
    releaseUnbound: async () => step("releaseUnbound"),
    releaseSession: async (sessionId) => step("releaseSession", sessionId),
    report: (message) => {
      reports.push(message);
    },
  };
  return { steps, calls, reports };
}

describe("startCheckout", () => {
  it("returns the payment URL once the session is bound and releases nothing", async () => {
    const { steps, calls, reports } = setup();
    assert.equal(await startCheckout(steps), "https://pay.test/cs_1");
    assert.deepEqual(calls, ["createSession", "bindSession:cs_1"]);
    assert.deepEqual(reports, []);
  });

  it("releases the reservation when the session cannot be created", async () => {
    const { steps, calls, reports } = setup({ createSession: true });
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, ["createSession", "releaseUnbound"]);
    assert.equal(reports.length, 1);
  });

  it("expires the session before releasing when the session cannot be bound", async () => {
    const { steps, calls } = setup({ bindSession: true });
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, [
      "createSession",
      "bindSession:cs_1",
      "expireSession:cs_1",
      "releaseSession:cs_1",
    ]);
  });

  it("keeps the reservation when the session cannot be expired", async () => {
    const { steps, calls, reports } = setup({
      bindSession: true,
      expireSession: true,
    });
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, [
      "createSession",
      "bindSession:cs_1",
      "expireSession:cs_1",
    ]);
    assert.equal(reports.length, 2);
  });

  it("reports a failed release and still resolves without a URL", async () => {
    const unbound = setup({ createSession: true, releaseUnbound: true });
    assert.equal(await startCheckout(unbound.steps), null);
    assert.equal(unbound.reports.length, 2);

    const bound = setup({ bindSession: true, releaseSession: true });
    assert.equal(await startCheckout(bound.steps), null);
    assert.equal(bound.reports.length, 2);
  });

  it("returns null when the bound session has no URL", async () => {
    const { steps, calls } = setup({}, null);
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, ["createSession", "bindSession:cs_1"]);
  });
});
