import { day, type Fan, type Profile } from "./types.ts";

export type Market = {
  name: string;
  size: number;
  current: number;
  previous: number;
  joins: number;
  intent: number;
};
type Resident = {
  place: string | null;
  fan: Pick<Fan, "recent" | "prior" | "joined" | "labels">;
};

/** "CITY, REGION" when a profile has both, otherwise null. */
export function marketName(profile: Pick<Profile, "city" | "home_region">) {
  const city = profile.city?.trim().toUpperCase(),
    region = profile.home_region?.trim().toUpperCase();
  return city && region ? city + ", " + region : null;
}

function withResident(
  market: Market,
  { recent, prior, joined, labels }: Resident["fan"],
  now: number,
): Market {
  return {
    name: market.name,
    size: market.size + 1,
    current: market.current + (recent ? 1 : 0),
    previous: market.previous + (prior ? 1 : 0),
    joins: market.joins + (joined >= now - 30 * day ? 1 : 0),
    intent:
      market.intent + (labels.has("Merchandise") || labels.has("VIP") ? 1 : 0),
  };
}

/** Member, activity and intent counts per market, in first-seen order. */
export function tallyMarkets(residents: Resident[], now: number) {
  const markets = new Map<string, Market>();
  for (const { place, fan } of residents) {
    if (!place) continue;
    const market = markets.get(place) ?? {
      name: place,
      size: 0,
      current: 0,
      previous: 0,
      joins: 0,
      intent: 0,
    };
    markets.set(place, withResident(market, fan, now));
  }
  return [...markets.values()];
}

/** Markets with at least five active fans that grew, fastest first. */
export function emergingMarkets(markets: Market[]) {
  return markets
    .filter((m) => m.size >= 5 && m.current >= 5 && m.current > m.previous)
    .sort(
      (a, b) =>
        b.current - b.previous - (a.current - a.previous) ||
        b.intent - a.intent,
    );
}
