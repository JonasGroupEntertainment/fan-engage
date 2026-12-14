import type { Product, Offer, Order } from "./store";
export type Edition = Product & { offer: Offer };
export type Interest = { fan_id: string; target: string; community_id: string };
export const categories = {
  merch: "Merch",
  bundle: "Bundles",
  digital: "Digital releases",
  vip: "VIP experiences",
};
export const day = 86400000;
export function phase(p: Edition, now: number) {
  const start = Date.parse(p.offer.starts_at),
    end = Date.parse(p.offer.ends_at);
  if (!(end > now)) return "hidden";
  if (!p.offer.active) return p.preview_visible ? "preview" : "hidden";
  if (start > now) return "upcoming";
  if (p.early_access && now < start + day) return "early";
  return "open";
}
export function priority(
  p: Edition,
  saved: Set<string>,
  past: Set<string>,
  star: boolean,
) {
  if (saved.has(p.offer_id)) return 4;
  if (saved.has(p.kind)) return 3;
  if (past.has(p.kind)) return 2;
  if (star && (p.early_access || p.kind === "vip")) return 1;
  return 0;
}
export const reasons = [
  "",
  "For active Superfans",
  "Based on past orders",
  "You follow this category",
  "On your wishlist",
];
export function outlook(
  p: Edition,
  signals: Interest[],
  orders: Order[],
  now: number,
) {
  const fans = new Set(
    signals
      .filter(
        (s) => s.community_id === p.community_id && s.target === p.offer_id,
      )
      .map((s) => s.fan_id),
  );
  const captured = orders.filter(
    (o) =>
      o.community_id === p.community_id &&
      o.offer_id === p.offer_id &&
      o.paid_at,
  );
  const converted = captured.filter(
    (o) => fans.has(o.fan_id) && o.refund < o.amount,
  ).length;
  const remaining = new Set(fans);
  for (const o of captured) remaining.delete(o.fan_id);
  const gross = captured.reduce((n, o) => n + o.amount - o.refund, 0);
  const contribution =
    gross - captured.length * (p.cost + p.fee) - p.fixed_cost;
  const active = phase(p, now) !== "hidden";
  const scenarios = [10, 25, 50].map((rate) => {
    const demand = (remaining.size * rate) / 100;
    const units = active ? Math.min(p.offer.inventory, demand) : 0;
    return {
      rate,
      units,
      revenue: Math.round(units * p.offer.price_cents),
      gain: Math.round(units * (p.offer.price_cents - p.cost - p.fee)),
    };
  });
  return {
    saved: fans.size,
    converted,
    remaining: remaining.size,
    scenarios,
    gross,
    contribution,
    active,
  };
}
