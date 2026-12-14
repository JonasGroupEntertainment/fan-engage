import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

// Bind the real handlers to in-memory substitutes. No network or credentials.
function load(path, deps) {
  const js = stripTypeScriptTypes(
    readFileSync(new URL("../frontend/" + path, import.meta.url), "utf8"),
  )
    .replace(/^import .*;$/gm, "")
    .replaceAll("export async function", "async function");
  return Function(
    ...Object.keys(deps),
    js +
      ";return " +
      (path.endsWith(".ts") && path.includes("download")
        ? "GET"
        : "{settle,applyRefund,reconcile}"),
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
