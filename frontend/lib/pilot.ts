import type { Order, Product } from "./store";

export const collection = [
  {
    kind: "bundle",
    title: "RaeLynn • Road Show Kit",
    contents:
      "Tour-inspired cotton tote\nCollectible enamel pin\nNumbered art print",
    price: 4900,
    cost: 2200,
    fee: 175,
    fixed: 25000,
    units: 100,
    needs: "Confirm samples, US shipping and production quote.",
  },
  {
    kind: "digital",
    title: "RaeLynn • Backstage Pages",
    contents:
      "A downloadable PDF photo journal with handwritten tour notes and a printable keepsake.",
    price: 900,
    cost: 0,
    fee: 60,
    fixed: 30000,
    units: 500,
    needs: "Clear photography and approve the final PDF.",
  },
  {
    kind: "vip",
    title: "RaeLynn • Soundcheck Circle",
    contents:
      "One soundcheck visit and group photo. Concert admission and travel excluded.",
    price: 12900,
    cost: 3500,
    fee: 415,
    fixed: 50000,
    units: 20,
    needs:
      "Confirm artist, venue, accessibility, date, staffing and ticket requirements.",
  },
] as const;

export function margin(net: number, afterRefunds: number) {
  return afterRefunds > 0
    ? ((net * 100) / afterRefunds).toFixed(1) + "%"
    : "N/A";
}
export type Origin = {
  fan_id: string;
  channel: string;
  campaign: string;
  medium: string;
  visited_at: string;
};
export function channelsForOrders(
  artist: string,
  products: Product[],
  orders: Order[],
  visits: Origin[],
) {
  const source = new Map(visits.map((v) => [v.fan_id, v]));
  const costs = new Map(
    products
      .filter((p) => p.community_id === artist)
      .map((p) => [p.offer_id, p.cost + p.fee]),
  );
  const groups = new Map<
    string,
    { label: string; count: number; revenue: number; contribution: number }
  >();
  for (const o of orders) {
    const cost = costs.get(o.offer_id);
    if (!o.paid_at || o.community_id !== artist || cost === undefined) continue;
    const v = source.get(o.fan_id);
    const label =
      v && Date.parse(v.visited_at) <= Date.parse(o.created_at)
        ? [v.channel, v.campaign, v.medium].join(" / ")
        : "Unattributed";
    const g = groups.get(label) ?? {
      label,
      count: 0,
      revenue: 0,
      contribution: 0,
    };
    g.count++;
    g.revenue += o.amount - o.refund;
    g.contribution += o.amount - o.refund - cost;
    groups.set(label, g);
  }
  return [...groups.values()].sort((a, b) => b.revenue - a.revenue);
}
export function remaining(end: string, now: number) {
  const minutes = Math.ceil((Date.parse(end) - now) / 60000);
  if (!(minutes > 0)) return "Closed";
  if (minutes >= 1440)
    return (
      Math.floor(minutes / 1440) +
      "d " +
      Math.floor((minutes % 1440) / 60) +
      "h left"
    );
  return Math.floor(minutes / 60) + "h " + (minutes % 60) + "m left";
}
