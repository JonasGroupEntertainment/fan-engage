import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { readReport } from "@/lib/read-report";
import { checkoutReady, type Product, type Offer, type Order } from "@/lib/store";

export function enabled() {
  return checkoutReady(
    process.env.FAN_STORE_MODE,
    process.env.STRIPE_SECRET_KEY,
    process.env.STRIPE_WEBHOOK_SECRET,
    process.env.VERCEL_ENV,
  );
}

export async function catalog(slug: string) {
  const db = createAdminClient();
  const [products, offers] = await Promise.all([
    readReport<Product>((a, b) =>
      db
        .from("store_editions")
        .select("*", { count: "exact" })
        .eq("community_id", slug)
        .order("offer_id")
        .range(a, b),
    ),
    readReport<Offer>((a, b) =>
      db
        .from("offers")
        .select("id,title,price_cents,inventory,starts_at,ends_at,active", { count: "exact" })
        .eq("community_id", slug)
        .like("slug", "fan-drop-%")
        .order("id")
        .range(a, b),
    ),
  ]);
  if (!products || !offers) throw Error("Catalog unavailable");
  const map = new Map(offers.map((o) => [o.id, o]));
  return products
    .map((p) => {
      const offer = map.get(p.offer_id);
      if (!offer) throw Error("Missing offer");
      return { ...p, offer };
    })
    .sort((a, b) => b.offer.starts_at.localeCompare(a.offer.starts_at));
}

export async function orders(slug: string, fan?: string) {
  const db = createAdminClient();
  const rows = await readReport<Order>((a, b) => {
    const q = db
      .from("store_orders")
      .select("*", { count: "exact" })
      .eq("community_id", slug)
      .neq("state", "expired");
    return (fan ? q.eq("fan_id", fan) : q)
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b);
  });
  if (!rows) throw Error("Orders unavailable");
  return rows;
}

export async function transition(
  artist: string,
  order_key: string,
  operation: string,
  session_key: string | null = null,
  intent_key: string | null = null,
  total: number | null = null,
) {
  const { error } = await createAdminClient().rpc("store_transition", {
    artist,
    order_key,
    operation,
    session_key,
    intent_key,
    total,
  });
  if (error) throw Error("Store transition failed");
}

/** Puts a held order with no payment session back on sale straight away. */
export async function releaseHold(artist: string, orderKey: string, buyer: string) {
  const { error } = await createAdminClient().rpc("store_release", {
    artist,
    order_key: orderKey,
    buyer,
  });
  if (error) throw Error("Store release failed");
}
