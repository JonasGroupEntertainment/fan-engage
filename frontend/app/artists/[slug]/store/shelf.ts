import { phase, type Edition } from "@/lib/demand";
import { gallery } from "@/lib/demand-data";
import { paidState, physical, type Order } from "@/lib/store";
import { superfan } from "@/lib/store-access";
import { enabled, orders } from "@/lib/store-data";
import { shelfEntry, type ShelfEntry } from "@/lib/store-shelf";
import { reconcile } from "@/lib/store-stripe";

export type ShelfItem = ShelfEntry & { p: Edition; photos: string[] };

/** The signed-in fan and what they are allowed to see for this artist. */
export type Shopper = {
  slug: string;
  fan: string;
  member: boolean;
  /** Categories and products the fan follows. */
  saved: Set<string>;
  isArtistActive: boolean;
  /** False when physical products are hidden because the fan lacks Premium. */
  canBuyPhysical: boolean;
};

/**
 * The fan's orders. When the fan has just come back from checkout with a held
 * order, the payment is checked first and the orders are read again.
 */
export async function settledOrders(slug: string, fan: string, initial: Order[], receipt: string | undefined) {
  const pending = initial.find((o) => o.id === receipt && o.state === "held");
  if (pending?.session_id) await reconcile(pending.session_id).catch(() => null);
  return pending ? await orders(slug, fan) : initial;
}

/** The products this fan may see, ranked with drop alerts first and then by score. */
export async function rankShelf(shopper: Shopper, products: Edition[], mine: Order[], now: number) {
  const { slug, fan, member, saved, isArtistActive, canBuyPhysical } = shopper;
  const available = products.filter(
    (p) => isArtistActive && phase(p, now) !== "hidden" && (!physical(p.kind) || canBuyPhysical),
  );
  const unlocked = available.length && member ? await superfan(slug, fan).catch(() => false) : false;
  const past = new Set<string>(
    products.filter((p) => mine.some((o) => o.offer_id === p.offer_id && paidState(o))).map((p) => p.kind),
  );
  const context = { now, mine, saved, past, isMember: member, isCheckoutOpen: enabled(), isSuperfan: unlocked };
  const ranked: ShelfItem[] = await Promise.all(
    available.map(async (p) => ({
      p,
      ...shelfEntry(p, context),
      photos: await gallery(p.photos, slug, p.offer_id),
    })),
  );
  ranked.sort((a, b) => Number(b.alert) - Number(a.alert) || b.score - a.score);
  return { available, ranked };
}
