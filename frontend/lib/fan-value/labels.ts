import { product } from "./classify.ts";
import type { Activity } from "./activity.ts";
import { day, type Receipt, type Segment, type Signal } from "./types.ts";

type Label = [segment: Segment, detail: string];
export type Catalog = {
  /** Edition kind by offer id. */
  products: Map<string, string>;
  /** "fan/offer" keys for every store payment. */
  purchased: Set<string>;
};

function engagementLabels(
  { days, recent, prior, last14 }: Activity,
  purchases: Receipt[],
  now: number,
): Label[] {
  const labels: Label[] = [];
  if (recent > 0 && days < 3)
    labels.push([
      "Early activity",
      days === 1 ? "First active day in 90" : "Two active days in 90",
    ]);
  if (days >= 3 && days < 7 && last14)
    labels.push([
      "Rising Superfans",
      days + " active days · " + (7 - days) + " more to seven",
    ]);
  if (!recent && prior >= 2 && !purchases.some((p) => p.when >= now - 30 * day))
    labels.push([
      "Cooling off",
      prior + " days in prior month · none in last 30 days",
    ]);
  return labels;
}

function purchaseLabels(purchases: Receipt[]): Label[] {
  const labels: Label[] = [];
  if (purchases.length >= 2)
    labels.push(["Repeat buyers", purchases.length + " paid orders"]);
  for (const r of purchases) {
    const label = product(r.kind);
    if (label) labels.push([label, "Previous purchase"]);
  }
  return labels;
}

/** Adds saved editions and category follows the fan has not already bought. */
function withSignalLabels(
  base: Map<Segment, string>,
  id: string,
  signals: Signal[],
  { products, purchased }: Catalog,
) {
  const labels = new Map(base);
  for (const s of signals) {
    const kind = products.get(s.target),
      label = product(kind ?? s.target);
    if (!label || purchased.has(id + "/" + s.target)) continue;
    if (kind || !labels.has(label))
      labels.set(label, kind ? "Saved edition" : "Category follow");
  }
  return labels;
}

/** Every segment a fan qualifies for, with the reason shown to admins. */
export function fanLabels(
  id: string,
  counts: Activity,
  purchases: Receipt[],
  signals: Signal[],
  catalog: Catalog,
  now: number,
) {
  const earned = new Map<Segment, string>([
    ...engagementLabels(counts, purchases, now),
    ...purchaseLabels(purchases),
  ]);
  return withSignalLabels(earned, id, signals, catalog);
}
