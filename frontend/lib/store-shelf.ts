/**
 * How one product appears to one fan on the store page: its sale phase,
 * whether the fan already has an order for it, whether it is locked to
 * Superfans, its ranking score and whether it earns a drop alert.
 *
 * Pure: no React, no `@/` imports, so node tests can load it.
 */
import { phase, priority, type Edition } from "./demand.ts";
import { restricted, type Order } from "./store.ts";

export type ShelfContext = {
  now: number;
  /** The fan's own orders for this artist. */
  mine: readonly Order[];
  /** Categories and products the fan follows. */
  saved: Set<string>;
  /** Categories the fan has bought from before. */
  past: Set<string>;
  isMember: boolean;
  isCheckoutOpen: boolean;
  isSuperfan: boolean;
};

export type ShelfEntry = ReturnType<typeof shelfEntry>;

export function shelfEntry(p: Edition, context: ShelfContext) {
  const { now, mine, saved, past, isMember, isCheckoutOpen, isSuperfan } = context;
  const state = phase(p, now);
  const owned = mine.some((o) => o.offer_id === p.offer_id);
  const locked = (state === "early" || restricted(p)) && !isSuperfan;
  const score = owned || !p.offer.inventory ? -1 : priority(p, saved, past, isSuperfan);
  const alert =
    isMember &&
    isCheckoutOpen &&
    !owned &&
    !locked &&
    p.offer.inventory > 0 &&
    (state === "open" || state === "early") &&
    (saved.has(p.kind) || saved.has(p.offer_id));
  return { state, owned, locked, score, alert };
}
