import { isoInstantToMs } from "./dates/iso-instant.ts";

export const kinds = ["merch", "bundle", "digital", "vip"] as const;
export type Kind = typeof kinds[number];

export type Product = {
  photos: string[];
  early_access: boolean;
  superfan_only: boolean;
  first_published_at: string | null;
  preview_visible: boolean;
  offer_id: string;
  community_id: string;
  kind: Kind;
  units: number;
  cost: number;
  fee: number;
  fixed_cost: number;
  contents: string;
  delivery: string;
  event_at: string | null;
};

export type Offer = {
  id: string;
  title: string;
  price_cents: number;
  inventory: number;
  active: boolean;
  starts_at: string;
  ends_at: string;
};

export type Order = {
  id: string;
  offer_id: string;
  community_id: string;
  fan_id: string;
  amount: number;
  refund: number;
  state: "held" | "paid" | "fulfilled" | "refunded" | "expired";
  created_at: string;
  paid_at: string | null;
  session_id: string | null;
  intent: string | null;
  delivered_at: string | null;
};

export const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export const physical = (kind: Kind) => kind === "merch" || kind === "bundle";

function cents(value: string) {
  return /^\d{1,6}(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : -1;
}

/**
 * True when only Superfans may buy this product.
 *
 * Fails closed: a product is open to everyone only when the stored flag is
 * exactly false. A missing column or any other value counts as restricted.
 */
export function restricted(product: { superfan_only?: unknown }): boolean {
  return product.superfan_only !== false;
}

export function draft(form: FormData, now: number) {
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const kind = field("kind") as Kind;
  const title = field("title");
  const contents = field("contents");
  const units = Number(field("units"));
  const price = cents(field("price"));
  const cost = cents(field("cost"));
  const fee = cents(field("fee"));
  const fixed = cents(field("fixed"));
  // The browser converts each local time to a UTC instant before submit.
  // A blank start means "now". Anything else that is not a real instant is refused.
  const start = field("start") ? isoInstantToMs(field("start")) : now;
  const end = isoInstantToMs(field("end"));
  const event = kind === "vip" ? isoInstantToMs(field("event")) : null;
  if (start === null || end === null || (kind === "vip" && event === null)) return null;
  if (
    !kinds.includes(kind) ||
    !title || title.length > 100 ||
    !contents || contents.length > 1500 ||
    !Number.isInteger(units) || units < 1 || units > 1000000 ||
    price < 100 ||
    Math.min(cost, fee, fixed) < 0 ||
    !(end > Math.max(start, now)) ||
    (event !== null && !(event >= end))
  )
    return null;
  if (kind === "bundle" && contents.split("\n").filter((l) => l.trim()).length < 2) return null;
  const delivery = kind === "vip" ? field("instructions") : "";
  if (kind === "vip" && (!delivery || delivery.length > 2000)) return null;
  return {
    title,
    superfan_only: form.get("exclusive") === "on",
    kind,
    units,
    price,
    cost,
    fee,
    fixed,
    contents,
    delivery,
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    event: event === null ? null : new Date(event).toISOString(),
  };
}

export function profit(p: Product, orders: Order[]) {
  const captured = orders.filter(
    (o) => o.offer_id === p.offer_id && o.community_id === p.community_id && o.paid_at,
  );
  const gross = captured.reduce((n, o) => n + o.amount, 0);
  const refunds = captured.reduce((n, o) => n + o.refund, 0);
  const costs = p.fixed_cost + captured.length * (p.cost + p.fee);
  return { gross, refunds, costs, net: gross - refunds - costs, count: captured.length };
}

export function paidState(o: Order) {
  return (o.state === "paid" || o.state === "fulfilled") && o.amount > o.refund;
}

export function checkoutReady(
  mode: string | undefined,
  key: string | undefined,
  secret: string | undefined,
  environment: string | undefined,
) {
  return (
    !!secret &&
    !!key &&
    ((mode === "test" && key.startsWith("sk_test_") && environment !== "production") ||
      (mode === "live" && key.startsWith("sk_live_") && environment === "production"))
  );
}
