import { isActiveSource, isCountedFan } from "./active-participant.ts";

export type Member = { fan_id: string; joined_at: string | null };
export type Fan = { id: string; is_internal: boolean | null; suspended: boolean | null; city: string | null; home_region: string | null };
export type Earn = { source: string; fan_id: string; created_at: string };
type Category = { category: string | null };
export type Sale = { fan_id: string; cents_spent: number | null; offers: Category | Category[] | null; fulfilled_at: string };

export function percent(part: number, total: number) {
  return total ? (100 * part / total).toFixed(1) + "%" : "N/A";
}

export function artistMetrics(members: Member[], profiles: Fan[], events: Earn[], purchases: Sale[], now: number, days: 30 | 90) {
  const fans = new Map(profiles.map(f => [f.id, f]));
  const ids = new Set<string>();
  const shopping = new Map<string,{merch:number;ticket:number}>();
  const markets = new Map<string, { members: number; active: number }>();
  const start = now - days * 86400000;
  const prior = start - days * 86400000;
  const before = new Set<string>(), current = new Set<string>();
  const merch = new Set<string>(), ticket = new Set<string>();
  let joins = 0, earlierJoins = 0, merchCents = 0, ticketCents = 0, located = 0, cityOnly = 0;
  for (const row of members) {
    const fan = fans.get(row.fan_id);
    if (!fan || ids.has(row.fan_id)) return null;
    if (!isCountedFan(fan)) continue;
    ids.add(fan.id);
    const time = Date.parse(row.joined_at ?? "");
    if (time >= start && time < now) joins++;
    else if (time >= prior && time < start) earlierJoins++;
  }
  for (const e of events) {
    // Shared definition: daily votes and participation points. Bulk awards such as badges do not count.
    if (!ids.has(e.fan_id) || !isActiveSource(e.source)) continue;
    const time = Date.parse(e.created_at);
    if (time >= start && time < now) current.add(e.fan_id);
    else if (time >= prior && time < start) before.add(e.fan_id);
  }
  for (const sale of purchases) {
    const time = Date.parse(sale.fulfilled_at);
    if (!ids.has(sale.fan_id) || !(time >= start && time < now) || !sale.cents_spent || sale.cents_spent < 0) continue;
    const kind = (Array.isArray(sale.offers) ? sale.offers[0] : sale.offers)?.category;
    if (kind === "merch") { merch.add(sale.fan_id); merchCents += sale.cents_spent; }
    if (kind === "ticket") { ticket.add(sale.fan_id); ticketCents += sale.cents_spent; }
  }
  for (const id of ids) {
    const fan = fans.get(id)!;
    const city = fan.city?.trim().replace(/\s+/g," ");
    const region = fan.home_region?.trim();
    if (city && !region) cityOnly++;
    if (!city || !region) continue;
    located++;
    const key = (city + ", " + region).toUpperCase();
    const market = markets.get(key) ?? {members:0,active:0};
    market.members++;
    if (current.has(id)) market.active++;
    markets.set(key,market);
    const buyers = shopping.get(key) ?? {merch:0,ticket:0};
    if (merch.has(id)) buyers.merch++;
    if (ticket.has(id)) buyers.ticket++;
    shopping.set(key,buyers);
  }
  const retained = [...before].filter(id => current.has(id)).length;
  const tour = [...markets].filter(([,m])=>m.members>=5).map(([name,m])=>{
    const buyers=shopping.get(name)!;
    const safe=(n:number)=>n>0 && n<5 ? null : n;
    return {name,...m,merch:safe(buyers.merch),ticket:safe(buyers.ticket)};
  }).sort((a,b)=>b.active-a.active||b.members-a.members);
  return {
    tour,
    members: ids.size, joins, earlierJoins, active: current.size, previous: before.size,
    retained, dormant: before.size - retained, located, cityOnly,
    merchBuyers: merch.size, merchCents, ticketBuyers: ticket.size, ticketCents,
    markets: [...markets].filter(([,m]) => m.members >= 5)
      .sort((a,b) => b[1].active-a[1].active || b[1].members-a[1].members || a[0].localeCompare(b[0]))
      .slice(0,5).map(([name,m]) => ({name,...m})),
  };
}
