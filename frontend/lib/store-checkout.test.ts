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

/** true fails every call, a number fails only that many first calls. */
type Failures = Partial<Record<keyof CheckoutSteps, boolean | number>>;

function setup(
  failures: Failures = {},
  { rejected = false, url = "https://pay.test/cs_1" as string | null } = {},
) {
  const calls: string[] = [];
  const reports: string[] = [];
  const seen = new Map<string, number>();
  const step = (name: keyof CheckoutSteps, detail = "") => {
    calls.push(detail ? name + ":" + detail : name);
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    const limit = failures[name];
    if (limit === true || (typeof limit === "number" && count <= limit)) {
      throw new Error(name + " failed");
    }
  };
  const steps: CheckoutSteps = {
    createSession: async () => {
      step("createSession");
      return { id: "cs_1", url };
    },
    isSessionRejected: () => rejected,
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

  it("releases the reservation when the session request is rejected", async () => {
    const { steps, calls, reports } = setup(
      { createSession: true },
      { rejected: true },
    );
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, ["createSession", "releaseUnbound"]);
    assert.equal(reports.length, 1);
  });

  it("asks again and binds when the first session request has no clear outcome", async () => {
    const { steps, calls } = setup({ createSession: 1 });
    assert.equal(await startCheckout(steps), "https://pay.test/cs_1");
    assert.deepEqual(calls, [
      "createSession",
      "createSession",
      "bindSession:cs_1",
    ]);
  });

  it("keeps the reservation when the session request has no clear outcome twice", async () => {
    const { steps, calls, reports } = setup({ createSession: true });
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, ["createSession", "createSession"]);
    assert.equal(reports.length, 2);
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
    const unbound = setup(
      { createSession: true, releaseUnbound: true },
      { rejected: true },
    );
    assert.equal(await startCheckout(unbound.steps), null);
    assert.equal(unbound.reports.length, 2);

    const bound = setup({ bindSession: true, releaseSession: true });
    assert.equal(await startCheckout(bound.steps), null);
    assert.equal(bound.reports.length, 2);
  });

  it("returns null when the bound session has no URL", async () => {
    const { steps, calls } = setup({}, { url: null });
    assert.equal(await startCheckout(steps), null);
    assert.deepEqual(calls, ["createSession", "bindSession:cs_1"]);
  });

  it("never binds a session after a release, whichever steps fail", async () => {
    const names = [
      "createSession",
      "bindSession",
      "expireSession",
      "releaseUnbound",
      "releaseSession",
    ] as const;
    const levels = [false, 1, true] as const;
    let combinations = 0;
    const visit = async (index: number, failures: Failures) => {
      if (index < names.length) {
        for (const level of levels) {
          await visit(index + 1, { ...failures, [names[index]]: level });
        }
        return;
      }
      for (const rejected of [false, true]) {
        const { steps, calls } = setup(failures, { rejected });
        await startCheckout(steps);
        const firstRelease = calls.findIndex((c) => c.startsWith("release"));
        const lastBind = calls.findLastIndex((c) => c.startsWith("bind"));
        assert.ok(
          firstRelease === -1 || lastBind < firstRelease,
          JSON.stringify({ failures, rejected, calls }),
        );
        assert.ok(calls.filter((c) => c.startsWith("bind")).length <= 1);
        combinations++;
      }
    };
    await visit(0, {});
    assert.equal(combinations, 486);
  });
});
