import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { ageBlock, startCheckout } from "../frontend/lib/store-checkout.ts";

// Bind the real handlers to in-memory substitutes. No network or credentials.
function load(path, deps, exported) {
  const js = stripTypeScriptTypes(
    readFileSync(new URL("../frontend/" + path, import.meta.url), "utf8"),
  )
    .replace(/^import .*;$/gm, "")
    .replaceAll("export async function", "async function");
  return Function(
    ...Object.keys(deps),
    js +
      ";return " +
      (exported ??
        (path.endsWith(".ts") && path.includes("download")
          ? "GET"
          : "{settle,applyRefund,reconcile}")),
  )(...Object.values(deps));
}
const metadata = {
  community_id: "artist",
  fan_id: "member",
  store_order: "order",
};
const session = {
  id: "cs",
  metadata,
  mode: "payment",
  status: "complete",
  payment_status: "paid",
  payment_intent: "pi",
  amount_total: 900,
  currency: "usd",
};
test("Stripe simulation validates member, amount and session before payment, expiry and refunds", async () => {
  const calls = [];
  const db = {
    from() {
      return this;
    },
    select() {
      return this;
    },
    eq() {
      return this;
    },
    maybeSingle() {
      return {
        data: { id: "order", amount: 900, fan_id: "member", session_id: "cs" },
      };
    },
  };
  const { settle, applyRefund } = load("lib/store-stripe.ts", {
    createAdminClient: () => db,
    transition: (...a) => calls.push(a),
  });
  for (const change of [
    { amount_total: 5 },
    { id: "wrong" },
    { metadata: { ...metadata, fan_id: "wrong" } },
    { currency: "eur" },
  ])
    await assert.rejects(settle({ ...session, ...change }));
  await settle({ ...session, payment_status: "unpaid" });
  assert.equal(calls.length, 0);
  await settle(session);
  await settle({ ...session, status: "expired" });
  await applyRefund({
    metadata,
    payment_intent: "pi",
    currency: "usd",
    amount_refunded: 450,
  });
  assert.deepEqual(calls, [
    ["artist", "order", "pay", "cs", "pi", 900],
    ["artist", "order", "expire", "cs"],
    ["artist", "order", "refund", null, "pi", 450],
  ]);
});
test("only the owner can obtain a short-lived digital link and refunds block delivery after reconciliation", async () => {
  let state = "fulfilled",
    fan = "other",
    signed = 0;
  const db = {
    from(table) {
      const row =
        table === "store_orders"
          ? {
              id: "order",
              community_id: "artist",
              fan_id: "member",
              state,
              offer_id: "item",
              session_id: "cs",
            }
          : {
              offer_id: "item",
              community_id: "artist",
              kind: "digital",
              delivery: "artist/test.pdf",
            };
      let match = true;
      return {
        select() {
          return this;
        },
        eq(k, v) {
          match &&= row[k] === v;
          return this;
        },
        maybeSingle() {
          return { data: match ? row : null };
        },
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "fan-paid-assets");
        return {
          createSignedUrl(path, ttl) {
            assert.equal(path, "artist/test.pdf");
            assert.equal(ttl, 60);
            signed++;
            return { data: { signedUrl: "https://example.invalid/test" } };
          },
        };
      },
    },
  };
  let refunded = false;
  const get = load("app/artists/[slug]/store/download/[id]/route.ts", {
    createClient: () => ({
      auth: { getUser: () => ({ data: { user: { id: fan } } }) },
    }),
    createAdminClient: () => db,
    reconcile: () => {
      if (refunded) state = "refunded";
    },
    NextResponse: { redirect: () => ({ status: 307 }) },
  });
  const request = async (slug = "artist") =>
    (await get(null, { params: { slug, id: "order" } })).status;
  assert.equal(await request(), 404);
  fan = "member";
  assert.equal(await request("other"), 404);
  assert.equal(await request(), 307);
  refunded = true;
  assert.equal(await request(), 404);
  assert.equal(signed, 1);
});

// Server actions leave by redirect, which throws. Capture where they went.
class Redirect extends Error {}
function loadActions(overrides = {}, failing = []) {
  const calls = [];
  const reports = [];
  const seen = new Map();
  // "create" fails every call, "create:once" fails only the first call.
  const step = (name, ...detail) => {
    calls.push([name, ...detail]);
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    if (
      failing.includes(name) ||
      (count === 1 && failing.includes(name + ":once"))
    )
      throw new Error(name + " failed");
  };
  const order = { session_id: "cs" };
  const db = {
    rpc(name, args) {
      calls.push([name, args]);
      return { data: "order", error: null };
    },
    from() {
      return this;
    },
    select() {
      return this;
    },
    eq() {
      return this;
    },
    maybeSingle() {
      return { data: order };
    },
  };
  const stripe = {
    checkout: {
      sessions: {
        create: async () => {
          step("create");
          return { id: "cs", url: "https://pay.invalid/cs" };
        },
        expire: async (id) => step("expire", id),
      },
    },
  };
  const product = {
    offer_id: "item",
    kind: "digital",
    contents: "Test",
    offer: { title: "Test", price_cents: 900 },
  };
  const deps = {
    phase: () => "open",
    memberAccess: () => true,
    kinds: [],
    revalidatePath: () => {},
    redirect: (to) => {
      throw new Redirect(to);
    },
    createClient: () => ({
      auth: {
        getUser: () => ({
          data: { user: { id: "member", email: "m@example.invalid" } },
        }),
      },
    }),
    createAdminClient: () => db,
    APP_URL: "https://app.invalid",
    isUnpublishedArtistSlug: () => false,
    requirePremiumFeature: () => ({ allowed: true }),
    getStripe: () => stripe,
    enabled: () => true,
    catalog: () => [product],
    transition: async (artist, order, operation, ...rest) =>
      step(operation, artist, order, ...rest),
    releaseHold: async (...a) => step("release", ...a),
    isSessionRejected: () => false,
    startCheckout,
    console: { error: (message) => reports.push(message) },
    superfan: () => true,
    buyerAgeBlock: () => null,
    restricted: () => false,
    physical: () => false,
    reconcile: () => ({ status: "open", url: "https://pay.invalid/cs" }),
    ...overrides,
  };
  const actions = load(
    "app/artists/[slug]/store/actions.ts",
    deps,
    "{buy,resume}",
  );
  const destination = async (run) => {
    try {
      await run();
    } catch (e) {
      if (e instanceof Redirect) return e.message;
      throw e;
    }
    return null;
  };
  return { ...actions, calls, reports, destination };
}
const store = "/artists/artist/store";
test("an adult buyer reserves a unit and is sent to payment", async () => {
  const { buy, calls, destination } = loadActions();
  assert.equal(
    await destination(() => buy("artist", "item")),
    "https://pay.invalid/cs",
  );
  assert.deepEqual(calls.slice(1), [
    ["create"],
    ["bind", "artist", "order", "cs"],
  ]);
});
test("checkout requires an adult buyer before any unit is reserved", async () => {
  for (const block of ["adult", "birthdate", "error"]) {
    const { buy, calls, destination } = loadActions({
      buyerAgeBlock: () => block,
    });
    assert.equal(
      await destination(() => buy("artist", "item")),
      store + "?status=" + block,
    );
    assert.deepEqual(calls, []);
  }
});
test("resuming a hold returns the payment link to adult buyers only and release stays open to all", async () => {
  const adult = loadActions();
  assert.equal(
    await adult.destination(() => adult.resume("artist", "order", false)),
    "https://pay.invalid/cs",
  );
  const minor = loadActions({ buyerAgeBlock: () => "adult" });
  assert.equal(
    await minor.destination(() => minor.resume("artist", "order", false)),
    store + "?status=adult",
  );
  assert.equal(
    await minor.destination(() => minor.resume("artist", "order", true)),
    store,
  );
  assert.deepEqual(minor.calls, [
    ["expire", "cs"],
    ["expire", "artist", "order", "cs"],
  ]);
});
const rejected = { isSessionRejected: () => true };
test("a reservation is released at once when the payment provider refuses the session", async () => {
  const { buy, calls, destination } = loadActions(rejected, ["create"]);
  assert.equal(
    await destination(() => buy("artist", "item")),
    store + "?status=failed",
  );
  assert.deepEqual(calls.slice(1), [
    ["create"],
    ["release", "artist", "order", "member"],
  ]);
});
test("a session request with no clear outcome is sent again and the recovered session is recorded", async () => {
  const { buy, calls, destination } = loadActions({}, ["create:once"]);
  assert.equal(
    await destination(() => buy("artist", "item")),
    "https://pay.invalid/cs",
  );
  assert.deepEqual(calls.slice(1), [
    ["create"],
    ["create"],
    ["bind", "artist", "order", "cs"],
  ]);
});
test("a session request with no clear outcome twice keeps the reservation", async () => {
  const { buy, calls, destination } = loadActions({}, ["create"]);
  assert.equal(
    await destination(() => buy("artist", "item")),
    store + "?status=failed",
  );
  assert.deepEqual(calls.slice(1), [["create"], ["create"]]);
});
test("a session that cannot be recorded is closed before the reservation is released", async () => {
  const { buy, calls, destination } = loadActions({}, ["bind"]);
  assert.equal(
    await destination(() => buy("artist", "item")),
    store + "?status=failed",
  );
  assert.deepEqual(calls.slice(1), [
    ["create"],
    ["bind", "artist", "order", "cs"],
    ["expire", "cs"],
    ["expire", "artist", "order", "cs"],
  ]);
});
test("a session that cannot be closed keeps its reservation for scheduled cleanup", async () => {
  const { buy, calls, destination } = loadActions({}, ["bind", "expire"]);
  assert.equal(
    await destination(() => buy("artist", "item")),
    store + "?status=failed",
  );
  assert.deepEqual(calls.at(-1), ["expire", "cs"]);
});
test("a failed release is reported and the buyer still lands on the store page", async () => {
  const { buy, reports, destination } = loadActions(rejected, [
    "create",
    "release",
  ]);
  assert.equal(
    await destination(() => buy("artist", "item")),
    store + "?status=failed",
  );
  assert.equal(reports.length, 2);
});
test("the age check reads the stored birth date and reports a failed read separately", async () => {
  let result = { data: { birth_date: "1990-01-01" }, error: null };
  const db = {
    from: () => db,
    select: () => db,
    eq: () => db,
    maybeSingle: () => result,
  };
  const { buyerAgeBlock } = load(
    "lib/store-access.ts",
    { createAdminClient: () => db, ageBlock, console: { error() {} } },
    "{buyerAgeBlock}",
  );
  assert.equal(await buyerAgeBlock("member"), null);
  result = { data: { birth_date: null }, error: null };
  assert.equal(await buyerAgeBlock("member"), "birthdate");
  result = { data: null, error: { code: "08006" } };
  assert.equal(await buyerAgeBlock("member"), "error");
});
