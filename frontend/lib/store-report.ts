/**
 * Store-wide figures for the admin fan commerce report.
 *
 * Pure: no React, no `@/` imports, so node tests can load it.
 */

/** Money and order counts for one edition, as returned by `profit`. */
export type EditionStats = {
  gross: number;
  refunds: number;
  costs: number;
  net: number;
  count: number;
};

export type StoreTotals = {
  gross: number;
  refunds: number;
  costs: number;
  net: number;
  /** Setup budgets of offline editions that have no captured order. */
  reserve: number;
};

type ReserveInput = { fixed_cost: number; offer: { active: boolean } };

/** Adds up the per-edition figures. `stats[i]` belongs to `products[i]`. */
export function storeTotals(
  products: readonly ReserveInput[],
  stats: readonly EditionStats[],
): StoreTotals {
  const total = (key: "gross" | "refunds" | "costs" | "net") => stats.reduce((n, r) => n + r[key], 0);
  const reserve = products.reduce(
    (sum, p, i) => sum + (!p.offer.active && !stats[i].count ? p.fixed_cost : 0),
    0,
  );
  return {
    gross: total("gross"),
    refunds: total("refunds"),
    costs: total("costs"),
    net: total("net"),
    reserve,
  };
}
