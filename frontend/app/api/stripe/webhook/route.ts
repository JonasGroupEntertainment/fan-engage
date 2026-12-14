import {settle,applyRefund} from "@/lib/store-stripe";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import {
  invoicePeriodEndIso,
  invoiceSubscriptionId,
} from "@/lib/stripe-moved-fields";
import {
  checkoutFanCommunity,
  checkoutSubscriptionRef,
  membershipPeriodColumns,
  membershipPeriodPatch,
  periodEndMissing,
} from "@/lib/stripe-membership-period";
import {
  isStripeEventReplay,
  monthlyCreditGrantRow,
  MONTHLY_CREDIT_CENTS,
  stripeEventCompletionPatch,
  stripeEventInsertOutcome,
  throwIfDbError,
} from "@/lib/stripe-webhook-processed";
import {
  invoiceShouldRefreshCredit,
  shouldGrantConversionPerks,
} from "@/lib/premium-trial";
import { stripeSignatureFailureWarning } from "@/lib/stripe-webhook-signature";
import { awardPoints } from "@/lib/points/award";
import { captureAppException } from "@/lib/sentry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/stripe/webhook
 *
 * Stripe delivery endpoint. Every request is verified against
 * STRIPE_WEBHOOK_SECRET. Every event_id is recorded in stripe_events
 * for idempotency — successful deliveries are replay no-ops.
 * Failed handlers leave processed_at null so Stripe retries re-run.
 *
 *   checkout.session.completed      → write stripe_subscription_id,
 *                                    current_period_end, tier, and
 *                                    cancel_at_period_end from the
 *                                    session's subscription. This is the
 *                                    event that carries fan metadata even
 *                                    when the subscription payload does not.
 *   customer.subscription.created  → flip membership to 'premium'.
 *                                    Referral points only if already active
 *                                    (no trial). A trial waits.
 *   customer.subscription.updated  → sync status (past_due / cancelled /
 *                                    active), period end, cancel-at-end.
 *                                    First time it becomes active after
 *                                    trialing, past_due, unpaid, or
 *                                    incomplete, grant referral points.
 *   customer.subscription.deleted  → revert to 'free', clear sub id.
 *                                    No perks if it never paid.
 *   invoice.paid                   → refresh the $5 monthly credit when
 *                                    money was collected. The first invoice
 *                                    with amount_paid > 0 also grants
 *                                    referral points.
 *   invoice.payment_failed         → tier → 'past_due' (retry grace).
 *                                    Does not grant perks.
 *
 * Founding Fan is claimed on join/onboarding, not here. This handler
 * does not grant or clear founder slots, and it does not change a
 * subscription's price.
 *
 * Configure the endpoint in Stripe dashboard:
 *   URL:      https://<host>/api/stripe/webhook
 *   Events:   checkout.session.completed, customer.subscription.*,
 *             invoice.paid, invoice.payment_failed
 *   Secret:   copy into STRIPE_WEBHOOK_SECRET in Vercel env vars.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.warn("stripe/webhook: STRIPE_WEBHOOK_SECRET not configured");
    await captureAppException(new Error("STRIPE_WEBHOOK_SECRET not configured"), {
      route: "/api/stripe/webhook",
      step: "missing-secret",
    });
    return NextResponse.json(
      { error: "webhook secret not configured" },
      { status: 500 },
    );
  }

  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "missing signature" }, { status: 400 });
  }

  // Raw body is required for signature verification — don't parse as JSON.
  const body = await request.text();

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(body, sig, secret);
  } catch (err) {
    // Event type is unknown: the body failed verification. Log a fixed
    // warning only — never the secret, signature header, or payload.
    console.warn(stripeSignatureFailureWarning(err));
    await captureAppException(new Error(stripeSignatureFailureWarning(err)), {
      route: "/api/stripe/webhook",
      step: "verify-signature",
    });
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }

  const admin = createAdminClient();

  // Idempotency check — have we already processed this event?
  const { data: existing } = await admin
    .from("stripe_events")
    .select("id, processed_at")
    .eq("id", event.id)
    .maybeSingle();

  if (isStripeEventReplay(existing?.processed_at)) {
    return NextResponse.json({ ok: true, replay: true });
  }

  // Record the raw event (first sight). We'll mark it processed after
  // the handler runs.
  if (!existing) {
    const { error: insertErr } = await admin.from("stripe_events").insert({
      id: event.id,
      type: event.type,
      community_id: extractCommunityId(event),
      fan_id: extractFanId(event),
      payload: event as unknown as Record<string, unknown>,
    });
    // A concurrent delivery may have inserted the row first (duplicate
    // key). Anything else means we cannot track this event, so ask
    // Stripe to retry rather than processing it untracked.
    if (stripeEventInsertOutcome(insertErr) === "failed") {
      console.error("stripe/webhook: event insert failed", insertErr?.message);
      await captureAppException(insertErr ?? new Error("stripe event insert failed"), {
        route: "/api/stripe/webhook",
        step: "insert-event",
        fan_id: extractFanId(event),
        event_type: event.type,
        code: insertErr?.code,
      });
      return NextResponse.json(
        { ok: false, error: "event log unavailable" },
        { status: 500 },
      );
    }
  }

  let processError: string | null = null;
  try {
    switch (event.type) {
      case "charge.refunded":
        await applyRefund(event.data.object as Stripe.Charge);
        break;
      case "checkout.session.expired":
        if(event.data.object.metadata?.store_order)await settle(event.data.object);
        break;
      case "checkout.session.completed":
        if(event.data.object.metadata?.store_order){
          await settle(event.data.object);
          break;
        }
        await handleCheckoutCompleted(
          event.data.object as Stripe.Checkout.Session,
          admin,
        );
        break;
      case "customer.subscription.created":
        await handleSubscriptionCreated(
          event.data.object as Stripe.Subscription,
          admin,
        );
        break;
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(
          event.data.object as Stripe.Subscription,
          event.data.previous_attributes as
            | Partial<Stripe.Subscription>
            | undefined,
          admin,
        );
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(
          event.data.object as Stripe.Subscription,
          admin,
        );
        break;
      case "invoice.paid":
        await handleInvoicePaid(
          event.data.object as Stripe.Invoice,
          event.id,
          admin,
        );
        break;
      case "invoice.payment_failed":
        await handleInvoicePaymentFailed(
          event.data.object as Stripe.Invoice,
          admin,
        );
        break;
      default:
        // Event recorded but we don't process it. Keeps the log useful
        // for debugging + future handler additions.
        break;
    }
  } catch (err) {
    processError = err instanceof Error ? err.message : String(err);
    console.error(`stripe/webhook: ${event.type} handler failed`, processError);
    await captureAppException(err, {
      route: "/api/stripe/webhook",
      step: "handler",
      fan_id: extractFanId(event),
      event_type: event.type,
    });
  }

  // Only stamp processed_at after a successful handler. A 500 with
  // processed_at set would make Stripe's retry a replay no-op and leave
  // a paying fan on free (A-P0-1).
  await admin
    .from("stripe_events")
    .update(stripeEventCompletionPatch(processError))
    .eq("id", event.id);

  if (processError) {
    // Return non-2xx so Stripe retries — after retry limits are hit
    // (72h) the event goes dead-letter but the row in stripe_events
    // preserves the payload for manual replay.
    return NextResponse.json({ ok: false, error: processError }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

// ─── Metadata extractors ──────────────────────────────────────────────────

function extractCommunityId(event: Stripe.Event): string | null {
  const obj = event.data.object as unknown as {
    metadata?: { community_id?: string };
  };
  return obj.metadata?.community_id ?? null;
}

function extractFanId(event: Stripe.Event): string | null {
  const obj = event.data.object as unknown as {
    metadata?: { fan_id?: string };
  };
  return obj.metadata?.fan_id ?? null;
}

// ─── Event handlers ───────────────────────────────────────────────────────

async function handleSubscriptionCreated(
  sub: Stripe.Subscription,
  admin: SupabaseClient,
) {
  const { fanId, communityId, billingPeriod } = parseSubMetadata(sub);
  if (!fanId || !communityId) {
    console.error(
      JSON.stringify({
        source: "stripe-webhook",
        event: "customer.subscription.created",
        subscriptionId: sub.id,
        error: "missing fan_id or community_id metadata",
      }),
    );
    return;
  }

  const full = await subscriptionWithPeriod(sub);
  const updates: Record<string, unknown> = {
    ...membershipPeriodColumns(
      membershipPeriodPatch(full, "customer.subscription.created"),
    ),
    billing_period: billingPeriod,
  };
  warnIfPeriodMissing(full, "customer.subscription.created");

  const { data: prior, error: priorErr } = await admin
    .from("fan_community_memberships")
    .select("first_paid_at")
    .eq("fan_id", fanId)
    .eq("community_id", communityId)
    .maybeSingle();
  throwIfDbError({ error: priorErr }, "subscription.created membership read");

  const { error: updErr } = await admin
    .from("fan_community_memberships")
    .update(updates)
    .eq("fan_id", fanId)
    .eq("community_id", communityId);
  throwIfDbError({ error: updErr }, "subscription.created membership update");

  // A trial (and any subscription that is not yet active) holds the paid
  // perks until the first real payment. A fan who already paid once does
  // not earn them again.
  if (
    shouldGrantConversionPerks({
      event: "customer.subscription.created",
      status: full.status,
      alreadyPaid: prior?.first_paid_at != null,
    })
  ) {
    await grantConversionPerks(fanId, communityId, admin);
  }
}

/**
 * Referral points for whoever referred this fan. Runs for an already-active
 * checkout, when a trial's first charge succeeds, and when a declined first
 * charge later succeeds. Safe to run twice: the referral ledger is unique.
 *
 * Does not claim or clear a Founding Fan slot, and does not change the
 * subscription price. The free badge is claimed on join/onboarding.
 */
async function grantConversionPerks(
  fanId: string,
  communityId: string | null,
  admin: SupabaseClient,
) {
  await awardReferralPoints(fanId, communityId, admin);
}

async function handleSubscriptionUpdated(
  sub: Stripe.Subscription,
  previous: Partial<Stripe.Subscription> | undefined,
  admin: SupabaseClient,
) {
  const meta = parseSubMetadata(sub);
  let fanId = meta.fanId;
  let communityId = meta.communityId;

  const { data: bySub, error: readErr } = await admin
    .from("fan_community_memberships")
    .select("fan_id, community_id, first_paid_at")
    .eq("stripe_subscription_id", sub.id)
    .maybeSingle();
  throwIfDbError({ error: readErr }, "subscription.updated membership read");

  let row = bySub;
  if (!fanId || !communityId) {
    if (!row) {
      console.error(
        JSON.stringify({
          source: "stripe-webhook",
          event: "customer.subscription.updated",
          subscriptionId: sub.id,
          error: "no matching membership",
        }),
      );
      return;
    }
    fanId = row.fan_id as string;
    communityId = row.community_id as string;
  } else if (!row) {
    // New subscription id not written yet (updated raced ahead of created).
    // Read the membership directly so a fan who already paid is not granted again.
    const { data: byFan, error: fanReadErr } = await admin
      .from("fan_community_memberships")
      .select("fan_id, community_id, first_paid_at")
      .eq("fan_id", fanId)
      .eq("community_id", communityId)
      .maybeSingle();
    throwIfDbError({ error: fanReadErr }, "subscription.updated membership read");
    row = byFan;
  }

  const full = await subscriptionWithPeriod(sub);
  warnIfPeriodMissing(full, "customer.subscription.updated");
  const updates = membershipPeriodColumns(
    membershipPeriodPatch(full, "customer.subscription.updated"),
  );

  let result = await admin
    .from("fan_community_memberships")
    .update(updates)
    .eq("stripe_subscription_id", sub.id)
    .select("fan_id");
  throwIfDbError(result, "subscription.updated membership update");
  if ((result.data?.length ?? 0) === 0 && fanId && communityId) {
    result = await admin
      .from("fan_community_memberships")
      .update(updates)
      .eq("fan_id", fanId)
      .eq("community_id", communityId)
      .select("fan_id");
    throwIfDbError(result, "subscription.updated membership update");
  }
  if ((result.data?.length ?? 0) === 0) {
    throw new Error(
      `subscription.updated: no membership for ${sub.id}`,
    );
  }

  // First time this subscription becomes active after a trial or a
  // failed charge. past_due → active is the dunning / card-update path
  // that trialing → active does not cover. Already-paid memberships
  // skip this so a later renewal recovery does not grant again.
  if (
    shouldGrantConversionPerks({
      event: "customer.subscription.updated",
      status: full.status,
      previousStatus: previous?.status ?? null,
      alreadyPaid: row?.first_paid_at != null,
    })
  ) {
    await grantConversionPerks(fanId, communityId, admin);
  }
}

async function handleSubscriptionDeleted(
  sub: Stripe.Subscription,
  admin: SupabaseClient,
) {
  // Stripe fires this when the subscription ends (after cancel_at_period_end
  // runs out, or after payment_failed retries exhaust). Revert to free.
  // Do not grant paid perks here. A trial or a declined first charge that
  // ends without a successful payment keeps first_paid_at null.
  const full = await subscriptionWithPeriod(sub, { required: false });
  warnIfPeriodMissing(full, "customer.subscription.deleted");
  // current_period_end is written when the subscription (or its items)
  // still carry it. A null read does not wipe a value already stored.
  const result = await admin
    .from("fan_community_memberships")
    .update(
      membershipPeriodColumns(
        membershipPeriodPatch(full, "customer.subscription.deleted"),
      ),
    )
    .eq("stripe_subscription_id", sub.id);
  throwIfDbError(result, "subscription.deleted membership update");
}

async function handleInvoicePaid(
  invoice: Stripe.Invoice,
  eventId: string,
  admin: SupabaseClient,
) {
  // An invoice paid against an active subscription — the canonical
  // signal that the subscription is healthy. If the fan was past_due,
  // this flips them back to premium. Also refresh the $5 monthly credit.
  const subId = invoiceSubscriptionId(invoice);
  if (!subId) return; // Non-subscription invoice — ignore.

  const { data: bySub, error: readErr } = await admin
    .from("fan_community_memberships")
    .select(
      "fan_id, community_id, subscription_tier, monthly_credit_refreshed_at, first_paid_at",
    )
    .eq("stripe_subscription_id", subId)
    .maybeSingle();
  throwIfDbError({ error: readErr }, "invoice.paid membership read");

  let membership = bySub;
  const matchedBySubscriptionId = Boolean(membership);
  if (!membership) {
    const keys = invoiceMembershipKeys(invoice);
    if (keys.fanId && keys.communityId) {
      const { data: byFan, error: fanErr } = await admin
        .from("fan_community_memberships")
        .select(
          "fan_id, community_id, subscription_tier, monthly_credit_refreshed_at, first_paid_at",
        )
        .eq("fan_id", keys.fanId)
        .eq("community_id", keys.communityId)
        .maybeSingle();
      throwIfDbError({ error: fanErr }, "invoice.paid membership read");
      membership = byFan;
    }
  }
  if (!membership) {
    console.error(
      JSON.stringify({
        source: "stripe-webhook",
        event: "invoice.paid",
        subscriptionId: subId,
        error: "no membership for subscription",
      }),
    );
    return;
  }

  const alreadyPaid = membership.first_paid_at != null;
  // First invoice with money collected. Covers a clean trial conversion
  // and a charge that failed, then succeeded on retry or a new card.
  // Runs before first_paid_at is stamped so a thrown grant is retried.
  const firstRealPayment = shouldGrantConversionPerks({
    event: "invoice.paid",
    amountPaidCents: invoice.amount_paid,
    alreadyPaid,
  });
  if (firstRealPayment) {
    await grantConversionPerks(
      membership.fan_id as string,
      membership.community_id as string,
      admin,
    );
  }

  const nowMs = Date.now();
  const updates: Record<string, unknown> = {
    ...(await invoicePeriodColumns(invoice, subId)),
  };

  // Monthly credit refresh — only if 25 days since last refresh (prevents
  // abuse where a user churns + re-subscribes to re-grant credit).
  // A $0 invoice (the start of a free trial) does not earn the credit.
  const refreshCredit = invoiceShouldRefreshCredit(
    invoice.amount_paid,
    membership.monthly_credit_refreshed_at as string | null,
    nowMs,
  );
  if (refreshCredit) {
    updates.monthly_credit_cents = MONTHLY_CREDIT_CENTS;
    updates.monthly_credit_refreshed_at = new Date(nowMs).toISOString();
  }
  if (firstRealPayment) {
    updates.first_paid_at = new Date(nowMs).toISOString();
  }

  // Membership first: if this fails we throw and Stripe retries, and no
  // ledger row has been written yet. Perks above are idempotent.
  const write = admin.from("fan_community_memberships").update(updates);
  const result = matchedBySubscriptionId
    ? await write.eq("stripe_subscription_id", subId)
    : await write
        .eq("fan_id", membership.fan_id as string)
        .eq("community_id", membership.community_id as string);
  throwIfDbError(result, "invoice.paid membership update");

  if (!refreshCredit) return;

  // Ledger row is an audit trail. The balance is already set above, so a
  // failed insert is logged but does not fail the event: a retry would
  // skip the refresh (refreshed_at is now recent) and could not repair it.
  const { error: grantErr } = await admin.from("credit_grants").insert(
    monthlyCreditGrantRow({
      fanId: membership.fan_id as string,
      communityId: membership.community_id as string,
      eventId,
    }),
  );
  if (grantErr) {
    console.error("invoice.paid credit_grants insert failed", grantErr.message);
  }
}

async function handleInvoicePaymentFailed(
  invoice: Stripe.Invoice,
  admin: SupabaseClient,
) {
  // Card declined — Stripe enters its retry schedule (3-4 attempts over
  // ~14 days). Flip to past_due so the UI can nudge the fan to update
  // their card, but keep access alive during the grace window. Do not
  // grant the credit or referral points. When a later attempt succeeds,
  // invoice.paid and past_due → active grant them once. If retries are
  // exhausted, Stripe fires subscription.deleted and we revert to 'free'
  // with nothing granted. Founding Fan is not granted or cleared here.
  const subId = invoiceSubscriptionId(invoice);
  if (!subId) return;

  const result = await admin
    .from("fan_community_memberships")
    .update({ subscription_tier: "past_due" })
    .eq("stripe_subscription_id", subId);
  throwIfDbError(result, "invoice.payment_failed membership update");
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function parseSubMetadata(sub: Stripe.Subscription) {
  const meta = sub.metadata ?? {};
  return {
    fanId: meta.fan_id ?? null,
    communityId: meta.community_id ?? null,
    tier: (meta.tier as "standard" | "founder" | undefined) ?? "standard",
    billingPeriod:
      (meta.billing_period as "monthly" | "annual" | undefined) ?? "monthly",
  };
}

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session,
  admin: SupabaseClient,
) {
  if (session.mode && session.mode !== "subscription") return;
  if (session.status && session.status !== "complete") return;

  const { fanId, communityId, billingPeriod } = checkoutFanCommunity(session);
  const ref = checkoutSubscriptionRef(session);
  if (!fanId || !communityId || !ref.id) {
    console.error(
      JSON.stringify({
        source: "stripe-webhook",
        event: "checkout.session.completed",
        sessionId: session.id,
        error: "missing fan, community, or subscription",
      }),
    );
    return;
  }

  let sub = (ref.expanded as Stripe.Subscription | null) ?? null;
  if (!sub || periodEndMissing(sub)) {
    sub = await getStripe().subscriptions.retrieve(ref.id);
  }
  warnIfPeriodMissing(sub, "checkout.session.completed");

  const updates: Record<string, unknown> = {
    ...membershipPeriodColumns(
      membershipPeriodPatch(sub, "checkout.session.completed"),
    ),
  };
  if (billingPeriod) updates.billing_period = billingPeriod;

  const result = await admin
    .from("fan_community_memberships")
    .update(updates)
    .eq("fan_id", fanId)
    .eq("community_id", communityId)
    .select("fan_id");
  throwIfDbError(result, "checkout.session.completed membership update");

  if ((result.data?.length ?? 0) === 0) {
    const insert = await admin.from("fan_community_memberships").insert({
      fan_id: fanId,
      community_id: communityId,
      ...updates,
    });
    throwIfDbError(insert, "checkout.session.completed membership insert");
  }
}

async function subscriptionWithPeriod(
  sub: Stripe.Subscription,
  opts?: { required?: boolean },
): Promise<Stripe.Subscription> {
  if (!periodEndMissing(sub)) return sub;
  try {
    return await getStripe().subscriptions.retrieve(sub.id);
  } catch (err) {
    if (opts?.required === false) {
      console.error(
        JSON.stringify({
          source: "stripe-webhook",
          event: "subscription.retrieve",
          subscriptionId: sub.id,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return sub;
    }
    throw err;
  }
}

async function invoicePeriodColumns(
  invoice: Stripe.Invoice,
  subId: string,
): Promise<Record<string, unknown>> {
  try {
    const sub = await getStripe().subscriptions.retrieve(subId);
    warnIfPeriodMissing(sub, "invoice.paid");
    const columns = membershipPeriodColumns(
      membershipPeriodPatch(sub, "invoice.paid"),
    );
    if (!columns.current_period_end) {
      const fallback = invoicePeriodEndIso(invoice);
      if (fallback) columns.current_period_end = fallback;
    }
    return columns;
  } catch (err) {
    const fallback = invoicePeriodEndIso(invoice);
    if (!fallback) throw err;
    console.error(
      JSON.stringify({
        source: "stripe-webhook",
        event: "invoice.paid",
        subscriptionId: subId,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return {
      subscription_tier: "premium",
      current_period_end: fallback,
      stripe_subscription_id: subId,
    };
  }
}

function warnIfPeriodMissing(sub: { id?: string }, event: string): void {
  if (!periodEndMissing(sub)) return;
  console.error(
    JSON.stringify({
      source: "stripe-webhook",
      event,
      subscriptionId: sub.id ?? null,
      error: "current_period_end missing on subscription and on subscription items",
    }),
  );
}

function invoiceMembershipKeys(invoice: Stripe.Invoice): {
  fanId: string | null;
  communityId: string | null;
} {
  const loose = invoice as unknown as {
    metadata?: { fan_id?: string; community_id?: string };
    parent?: {
      subscription_details?: {
        metadata?: { fan_id?: string; community_id?: string };
      } | null;
    } | null;
    subscription_details?: {
      metadata?: { fan_id?: string; community_id?: string };
    } | null;
  };
  const meta =
    loose.parent?.subscription_details?.metadata ??
    loose.subscription_details?.metadata ??
    loose.metadata ??
    {};
  return {
    fanId: meta.fan_id ?? null,
    communityId: meta.community_id ?? null,
  };
}

/**
 * When a referred fan goes Premium, credit 500 base points to the referrer
 * and mark the referral as verified. apply_points_award multiplies once
 * for a Founding Fan or Premium referrer and syncs totals. Idempotent —
 * a points_ledger row keyed on source_ref guards against double-award
 * on Stripe webhook replays.
 */
async function awardReferralPoints(
  fanId: string,
  communityId: string | null,
  admin: SupabaseClient,
): Promise<void> {
  const { data: referral, error: referralErr } = await admin
    .from("referrals")
    .select("id, referrer_id, community_id")
    .eq("referred_id", fanId)
    .eq("status", "pending")
    .maybeSingle();
  throwIfDbError({ error: referralErr }, "referral read");

  if (!referral) return;

  const REFERRAL_POINTS = 500;
  const sourceRef = `referral_conversion:${referral.id}`;
  const resolvedCommunity =
    communityId ?? (referral.community_id as string | null) ?? undefined;

  // Throws on a real write failure so the referral stays pending and
  // Stripe retries. A duplicate source_ref returns 0.
  const awarded = await awardPoints(admin, {
    fanId: referral.referrer_id,
    delta: REFERRAL_POINTS,
    source: "referral",
    sourceRef,
    note: "Referred fan went Premium",
    ...(resolvedCommunity ? { communityId: resolvedCommunity } : {}),
  });

  let pointsAwarded = awarded;
  if (pointsAwarded === 0) {
    const { data: existing, error: existingErr } = await admin
      .from("points_ledger")
      .select("delta")
      .eq("source_ref", sourceRef)
      .maybeSingle();
    throwIfDbError({ error: existingErr }, "referral ledger read");
    if (typeof existing?.delta === "number") pointsAwarded = existing.delta;
  }

  // Mark converted. Use verified_at (existing schema column) — the status
  // moves to 'verified' which also triggers the award_referral_badges trigger.
  // Only reached after the ledger row exists, so a retry cannot pay twice
  // and a failed award cannot mark the referral done with no points.
  const { error: verifyErr } = await admin
    .from("referrals")
    .update({
      status: "verified",
      ...(pointsAwarded > 0 ? { points_awarded: pointsAwarded } : {}),
      verified_at: new Date().toISOString(),
    })
    .eq("id", referral.id);
  throwIfDbError({ error: verifyErr }, "referral verify");
}

