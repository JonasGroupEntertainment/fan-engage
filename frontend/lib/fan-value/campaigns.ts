import { isTestCampaign } from "../fan-growth.ts";
import { day, type Entry, type Fan } from "./types.ts";

export type Campaign = {
  name: string;
  visits: number;
  joins: number;
  buyers: number;
  cents: number;
  repeat: number;
};
type Joiner = Pick<Fan, "joined" | "recent" | "purchases">;

/** True when the member enrolled within seven days after the visit. */
function isCredited(fan: Joiner, visit: number) {
  return visit <= fan.joined && fan.joined < visit + 7 * day;
}

/** Sales on orders the member placed after enrolling. */
function salesAfterJoining(fan: Joiner) {
  const paid = fan.purchases.filter((p) => p.ordered >= fan.joined);
  return {
    orders: paid.length,
    amount: paid.reduce((s, p) => s + p.amount, 0),
  };
}

function withJoin(
  campaign: Campaign,
  fan: Joiner,
  sales: ReturnType<typeof salesAfterJoining>,
): Campaign {
  return {
    ...campaign,
    joins: campaign.joins + 1,
    buyers: campaign.buyers + (sales.orders ? 1 : 0),
    cents: campaign.cents + sales.amount,
    repeat: campaign.repeat + (fan.recent >= 2 ? 1 : 0),
  };
}

function emptyCampaign(name: string): Campaign {
  return { name, visits: 0, joins: 0, buyers: 0, cents: 0, repeat: 0 };
}

/**
 * Visits, joins and credited sales per source / campaign / medium, in
 * first-seen order, with the total sales credited to any campaign.
 */
export function tallyCampaigns(visits: Entry[], members: Map<string, Joiner>) {
  const campaigns = new Map<string, Campaign>();
  let credited = 0;
  for (const v of visits) {
    if (isTestCampaign(v.campaign)) continue;
    const name = [v.channel, v.campaign, v.medium].join(" / ");
    const seen = campaigns.get(name) ?? emptyCampaign(name);
    const visited = { ...seen, visits: seen.visits + 1 };
    const fan = v.fan_id ? members.get(v.fan_id) : null;
    if (!fan || !isCredited(fan, Date.parse(v.visited_at))) {
      campaigns.set(name, visited);
      continue;
    }
    const sales = salesAfterJoining(fan);
    credited += sales.amount;
    campaigns.set(name, withJoin(visited, fan, sales));
  }
  return { campaigns: [...campaigns.values()], credited };
}

function nextAction(c: Campaign, test: boolean) {
  return test
    ? "Test a small increase"
    : c.visits < 100
      ? "Collect more visits"
      : c.joins < 20
        ? "Test signup copy"
        : c.repeat < 5
          ? "Improve onboarding"
          : "Test an offer";
}

/** Campaigns ready for a budget test first, then by sales per visit. */
export function rankSources(campaigns: Campaign[]) {
  return campaigns
    .map((c) => {
      const test = c.visits >= 100 && c.joins >= 20 && c.buyers >= 5;
      return {
        ...c,
        perVisit: c.cents / c.visits,
        test,
        action: nextAction(c, test),
      };
    })
    .sort(
      (a, b) =>
        Number(b.test) - Number(a.test) ||
        b.perVisit - a.perVisit ||
        b.joins - a.joins,
    );
}
