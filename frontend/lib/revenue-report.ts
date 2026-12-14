export function recurring(periods: (string | null)[], monthly: number | null, annual: number | null) {
  let cents = 0, unknown = 0;
  for (const period of periods) {
    if (period === "monthly" && monthly != null) cents += monthly;
    else if (period === "annual" && annual != null) cents += annual / 12;
    else unknown++;
  }
  return { cents: Math.round(cents), unknown, priced: periods.length - unknown };
}

type Invoice = {
  invoice: string | null; amount: string | number | null; currency: string | null;
  modern: string | null; legacy: string | null; community_id: string | null;
};

export function invoiceTotals(rows: Invoice[], community: string) {
  const paid = new Map<string, number>();
  let excluded = 0;
  for (const row of rows) {
    const tagged = row.modern || row.legacy;
    if (tagged !== community) continue;
    if ((row.community_id && row.community_id !== community) ||
        (row.legacy && row.legacy !== community) || !row.invoice ||
        row.currency !== "usd" || !/^\d+$/.test(String(row.amount)) ||
        !Number.isSafeInteger(Number(row.amount))) {
      excluded++;
      continue;
    }
    const amount = Number(row.amount);
    if (paid.has(row.invoice) && paid.get(row.invoice) !== amount) return null;
    paid.set(row.invoice, amount);
  }
  const amounts = [...paid.values()].filter((amount) => amount > 0);
  return { count: amounts.length, cents: amounts.reduce((a, b) => a + b, 0), excluded };
}

type Category = { category: string };
export function orderTotals(rows: { cents_spent: number | null; offers: Category | Category[] | null }[]) {
  const totals = { merch: 0, experience: 0, ticket: 0, other: 0 };
  for (const row of rows) {
    const offer = Array.isArray(row.offers) ? row.offers[0] : row.offers;
    const key = offer?.category;
    const category = key === "merch" || key === "experience" || key === "ticket" ? key : "other";
    totals[category] += row.cents_spent ?? 0;
  }
  return { ...totals, count: rows.length };
}
