"use client";

import { useEffect } from "react";
import { purchaseDedupeKey, purchaseEventParams } from "@/lib/analytics/ga";
import { trackGaEvent } from "@/lib/analytics/ga-browser";

/**
 * Fires purchase once when Stripe sends the fan back to /premium/welcome
 * with a completed Checkout Session. The session id is the transaction
 * id. Email and name stay on the page and are not sent.
 */
export default function PurchaseEvent({
  status,
  sessionId,
  amountTotal,
  currency,
  billingPeriod,
}: {
  status: "complete" | "pending" | "unknown";
  sessionId: string;
  amountTotal: number | null;
  currency: string | null;
  billingPeriod: string | null;
}) {
  useEffect(() => {
    if (status !== "complete") return;
    const params = purchaseEventParams({
      sessionId,
      amountTotal,
      currency,
      billingPeriod,
    });
    if (!params || typeof params.transaction_id !== "string") return;
    const key = purchaseDedupeKey(params.transaction_id);
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Private mode can block storage. One hit for this mount still sends.
    }
    trackGaEvent("purchase", params);
  }, [amountTotal, billingPeriod, currency, sessionId, status]);

  return null;
}
