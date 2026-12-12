"use client";

import type { ReactNode } from "react";
import { checkoutEventParams } from "@/lib/analytics/ga";
import { trackGaEvent } from "@/lib/analytics/ga-browser";
import { createCheckoutSessionAction } from "./actions";

/**
 * Starts Stripe Checkout and records begin_checkout. The hit carries the
 * plan price and billing period only — no fan id, email, or name.
 */
export default function PremiumCheckoutForm({
  billingPeriod,
  communityId,
  valueCents,
  trial,
  children,
}: {
  billingPeriod: "monthly" | "annual";
  communityId: string;
  valueCents: number;
  trial: boolean;
  children: ReactNode;
}) {
  return (
    <form
      action={createCheckoutSessionAction}
      className="contents"
      onSubmit={() => {
        const params = checkoutEventParams({ billingPeriod, valueCents, trial });
        if (params) trackGaEvent("begin_checkout", params);
      }}
    >
      <input type="hidden" name="billing_period" value={billingPeriod} />
      <input type="hidden" name="community" value={communityId} />
      {children}
    </form>
  );
}
