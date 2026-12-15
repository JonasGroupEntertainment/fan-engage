export const day = 86400000;
export type Profile = {
  first_name: string | null;
  city: string | null;
  home_region: string | null;
  email_opted_in: boolean | null;
  email_consent_at: string | null;
};
export type Member = { fan_id: string; joined_at: string; fans: Profile };
export type Action = { fan_id: string; created_at: string; source: string };
export type Signal = { fan_id: string; target: string };
export type Edition = { offer_id: string; kind: string };
export type Sale = {
  id: string;
  fan_id: string;
  created_at: string;
  cents_spent: number;
  offer_id: string;
  offers: { category: string } | null;
};
export type Payment = {
  id: string;
  fan_id: string;
  created_at: string;
  paid_at: string;
  amount: number;
  refund: number;
  offer_id: string;
};
export type Entry = {
  fan_id: string | null;
  campaign: string;
  channel: string;
  medium: string;
  visited_at: string;
};
export type Inputs = {
  members: Member[];
  events: Action[];
  signals: Signal[];
  editions: Edition[];
  sales: Sale[];
  payments: Payment[];
  visits: Entry[];
};
export type Receipt = {
  when: number;
  ordered: number;
  amount: number;
  kind: string;
};
export const segments = [
  "Early activity",
  "Rising Superfans",
  "Cooling off",
  "Merchandise",
  "VIP",
  "Repeat buyers",
] as const;
export type Segment = (typeof segments)[number];
export type Fan = {
  id: string;
  joined: number;
  name: string;
  consent: boolean;
  days: number;
  prior: number;
  recent: number;
  labels: Map<Segment, string>;
  value: number;
  purchases: Receipt[];
};
