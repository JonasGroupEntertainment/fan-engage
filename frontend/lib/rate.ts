// One floor for every displayed rate and every rate-based advisor trigger.
// Five matches the small-group rule already used across the reports: a market
// needs five members to be listed, buyer cells of one to four are hidden, and
// fan value benchmarks wait for five buyers. Below five, a single fan moves a
// rate by more than 20 points, so the figure describes individuals, not a trend.
export const MIN_RATE_SAMPLE = 5;

export function hasRateSample(total: number): boolean {
  return total >= MIN_RATE_SAMPLE;
}

export function percent(part: number, total: number): string {
  return total ? (100 * part / total).toFixed(1) + "%" : "N/A";
}

export function tooFewNote(unit = "fans"): string {
  return "Too few " + unit + " for a rate yet";
}

function isSmallSample(total: number): boolean {
  return total > 0 && !hasRateSample(total);
}

// A rate for inline text and table cells. The caller keeps showing raw counts
// next to it. `suffix` is only added when a percentage is shown.
export function rate(part: number, total: number, unit = "fans", suffix = ""): string {
  if (isSmallSample(total)) return tooFewNote(unit);
  return percent(part, total) + suffix;
}

// Value and caption for a headline tile. With a small sample the headline is
// the raw count and the caption explains why no percentage is shown.
export function rateTile(part: number, total: number, counts: string, unit = "fans"): [string, string] {
  if (isSmallSample(total)) return [part + " of " + total, tooFewNote(unit)];
  return [percent(part, total), counts];
}
