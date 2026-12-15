import type { Inputs, Receipt } from "./types.ts";

type Owned = [fan: string, receipt: Receipt];

/** Store payments, net of refunds, labelled with their edition kind. */
function storeReceipts(input: Inputs, products: Map<string, string>): Owned[] {
  return input.payments.map((p) => [
    p.fan_id,
    {
      when: Date.parse(p.paid_at),
      ordered: Date.parse(p.created_at),
      amount: p.amount - p.refund,
      kind: products.get(p.offer_id) ?? "",
    },
  ]);
}

/** Other fulfilled purchases that are not already counted as store payments. */
function otherReceipts(input: Inputs, products: Map<string, string>): Owned[] {
  const storeIds = new Set(input.payments.map((p) => p.id));
  return input.sales
    .filter((p) => !(storeIds.has(p.id) || products.has(p.offer_id)))
    .map((p) => [
      p.fan_id,
      {
        when: Date.parse(p.created_at),
        ordered: Date.parse(p.created_at),
        amount: p.cents_spent,
        kind: p.offers?.category ?? "",
      },
    ]);
}

/** Paid receipts per fan: store payments first, then other purchases. */
export function collectReceipts(
  input: Inputs,
  products: Map<string, string>,
  now: number,
) {
  const receipts = new Map<string, Receipt[]>();
  const owned = [
    ...storeReceipts(input, products),
    ...otherReceipts(input, products),
  ];
  for (const [fan, receipt] of owned) {
    if (receipt.amount <= 0 || !(receipt.when < now)) continue;
    const batch = receipts.get(fan) ?? [];
    batch.push(receipt);
    receipts.set(fan, batch);
  }
  return receipts;
}
