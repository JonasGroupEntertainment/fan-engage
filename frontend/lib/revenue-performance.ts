export type Campaign = {
  campaign: string;
  channel: string;
  medium: string;
  visits: number;
  joins: number;
  buyers: number;
  cents: number;
  provisional: boolean;
};
export type Market = {
  market: string;
  members: number;
  active: number;
  buyers: number | null;
};
export type Sales = {
  offers: number | null;
  sales: number;
  previous: number;
  merch: number;
  tickets: number;
  buyers: number;
  campaigns: Campaign[];
  markets: Market[];
};
export type Goals = { joins: number; repeats: number; sales_cents: number };
export type BriefRow = {
  name: string;
  joined: number;
  active: number;
  repeat: number;
  priority: string;
  ai: boolean;
  sales: Sales;
  goals: Goals | null;
};
export const money = (n: number) =>
  (n / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export function goals(values: unknown[]): Goals | null {
  if (
    values.length !== 3 ||
    values.some((v) => typeof v !== "string" || !/^\d+$/.test(v))
  )
    return null;
  const [joins, repeats, dollars] = values.map(Number);
  if (
    Math.min(joins, repeats, dollars) < 1 ||
    Math.max(joins, repeats) > 1000000 ||
    dollars > 100000000
  )
    return null;
  return { joins, repeats, sales_cents: dollars * 100 };
}
export function demand(markets: Market[]) {
  return markets
    .filter((m) => m.members >= 5)
    .map((m) => ({
      ...m,
      score:
        m.members +
        2 * m.active +
        5 * (m.buyers !== null && m.buyers >= 5 ? m.buyers : 0),
    }))
    .sort((a, b) => b.score - a.score || a.market.localeCompare(b.market));
}
export function campaignLabel(c: Campaign) {
  return [c.campaign, c.channel, c.medium].join(" / ");
}
export function offerStatus(s: Sales) {
  if (s.offers === null)
    return "Paid offer availability could not be verified.";
  if (!s.offers)
    return "No active paid offer in the in-app catalog. Approve an offer and test checkout before evaluating sales conversion.";
  return (
    "Current paid offers in the catalog · " +
    s.offers +
    ". Check tier and checkout eligibility before promotion."
  );
}
export function nextTest(s: Sales) {
  if (s.offers === 0)
    return "Run a tracked signup test while preparing a paid offer. Measure sales only after launch.";
  if (s.offers === null) return "Verify the catalog before promoting an offer.";
  const confirmed = s.campaigns
    .filter((c) => !c.provisional && c.cents > 0)
    .sort((a, b) => b.cents - a.cents)[0];
  if (confirmed)
    return (
      "Repeat " +
      campaignLabel(confirmed) +
      " on a comparable audience and check sales per visit."
    );
  if (s.campaigns.some((c) => c.joins))
    return "Test one available offer after signup. Compare buyers per new member after 30 days.";
  if (s.campaigns.length)
    return "Test the signup flow on mobile and compare joins per visit after seven days.";
  return "Share the same invitation through two tracked channels. Compare joins per visit before increasing spend.";
}
export function renderBrief(
  start: string,
  end: string,
  rows: BriefRow[],
  url: string,
) {
  const subject = "Weekly artist growth | " + start + " to " + end;
  const text = [
    subject,
    "",
    ...rows.flatMap((r) => {
      const s = r.sales,
        g = r.goals,
        c = s.campaigns[0],
        m = demand(s.markets)[0];
      return [
        r.name,
        "New memberships " +
          r.joined +
          " · Active " +
          r.active +
          " · Repeat " +
          r.repeat,
        "Fulfilled sales " +
          money(s.sales) +
          " vs " +
          money(s.previous) +
          " prior week · " +
          s.buyers +
          " buyers",
        "Tickets " + money(s.tickets) + " · Merchandise " + money(s.merch),
        g
          ? "Weekly targets · " +
            g.joins +
            " new memberships · " +
            g.repeats +
            " repeat participants · " +
            money(g.sales_cents) +
            " sales"
          : "Weekly targets not set.",
        (r.ai ? "AI ranked" : "Rule-based") + " priority · " + r.priority,
        c
          ? "Leading tracked placement · " +
            campaignLabel(c) +
            " · " +
            c.visits +
            " visits · " +
            c.joins +
            " joins · " +
            c.buyers +
            " buyers · " +
            money(c.cents) +
            (c.provisional ? " (provisional)" : "")
          : "No tracked campaigns in the 90-day window.",
        m
          ? "Market to investigate · " +
            m.market +
            " · " +
            m.members +
            " members · " +
            m.active +
            " active"
          : "No market with five complete profiles.",
        offerStatus(s),
        nextTest(s),
        "",
      ];
    }),
    "UTC weeks, current eligible memberships only. Campaign figures cover visits in the last 90 days " +
      "and purchases fulfilled within 30 days of joining. They may overlap weekly sales. " +
      "External sales are excluded.",
    "",
    url,
  ].join("\n");
  const safe = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return {
    subject,
    text,
    html:
      '<div style="font:16px/1.6 Arial;color:#142d46">' +
      safe.replace(/\n/g, "<br>") +
      "</div>",
  };
}
