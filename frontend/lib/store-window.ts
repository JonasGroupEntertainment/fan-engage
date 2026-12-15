/**
 * When the Superfan early window opens for a product that is about to be
 * published. Mirrors the rule in the store_publish database function, which
 * is what enforces it. This copy lets the admin page show the times first.
 *
 * The rule:
 * - The early window is the first 24 hours after the product's start time.
 * - If that start time has already passed when the product is published,
 *   the start moves to the moment of publishing, so the window is not lost
 *   while a draft waits.
 * - A product that already has an order (held, paid, fulfilled or refunded)
 *   keeps its start time. Pausing and publishing again cannot give it a
 *   second early window.
 * - A start that moves must still leave time for everyone else: general
 *   access has to begin before sales close, or publishing is refused.
 *
 * Pure: no React, no `@/` imports, so node tests can load it.
 */
import { day } from "./demand.ts";

export type PublishPlan = {
  /** When sales open, or for early access, when the Superfan window opens. */
  opensAt: string;
  /** When everyone else can buy. Null when the product has no early access. */
  generalAccessAt: string | null;
  /** True when publishing now moves the start time to the publish time. */
  isRestartedAtPublish: boolean;
  /** True when publishing is refused because general access would never open. */
  isWindowTooShort: boolean;
};

type WindowInput = {
  early_access: boolean;
  offer: { starts_at: string; ends_at: string };
};

/** The end of the Superfan early window that starts at `startsAt`. */
export function generalAccessAt(startsAt: string): string {
  return new Date(Date.parse(startsAt) + day).toISOString();
}

/** What publishing this product at `now` would do to its access times. */
export function publishPlan(
  edition: WindowInput,
  hasOrders: boolean,
  now: number,
): PublishPlan {
  const { starts_at: startsAt, ends_at: endsAt } = edition.offer;
  if (!edition.early_access) {
    return {
      opensAt: startsAt,
      generalAccessAt: null,
      isRestartedAtPublish: false,
      isWindowTooShort: false,
    };
  }
  const isRestartedAtPublish = !hasOrders && Date.parse(startsAt) <= now;
  const opensAt = isRestartedAtPublish ? new Date(now).toISOString() : startsAt;
  const generalAt = generalAccessAt(opensAt);
  return {
    opensAt,
    generalAccessAt: generalAt,
    isRestartedAtPublish,
    isWindowTooShort:
      !hasOrders && Date.parse(generalAt) >= Date.parse(endsAt),
  };
}
