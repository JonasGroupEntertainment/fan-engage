/** Rows collected per fan, in their original order. */
export function group<T extends { fan_id: string }>(rows: T[]) {
  const result = new Map<string, T[]>();
  for (const r of rows) {
    const batch = result.get(r.fan_id) ?? [];
    batch.push(r);
    result.set(r.fan_id, batch);
  }
  return result;
}
/** Engagement tier for a count of active days in a 90-day window. */
export function tier(days: number) {
  return days >= 7
    ? "Superfan"
    : days >= 3
      ? "Regular"
      : days >= 1
        ? "Participant"
        : "Quiet";
}
/** The purchase-interest segment for an edition kind or offer category. */
export function product(kind: string) {
  return ["merch", "bundle"].includes(kind)
    ? "Merchandise"
    : kind === "vip" || kind === "experience"
      ? "VIP"
      : null;
}
