import type { Segment } from "@/lib/fan-value";

/** The suggested next step shown under each fan opportunity group. */
export const next: Record<Segment, string> = {
  "Early activity":
    "Invite these fans back to vote in the app. They participated on one or two days in 90, " +
    "including at least one in the last 30.",
  "Rising Superfans":
    "Feature the weekly challenge for fans with 3–6 active days in 90 and activity in the last 14 days.",
  "Cooling off":
    "Test a return invitation for fans with at least two active days 31–60 days ago " +
    "and no qualifying activity or retained purchase in the past 30 days.",
  Merchandise:
    "Test a merchandise preview with fans who saved a product, followed the category or bought merchandise.",
  VIP: "Gauge interest in a soundcheck with fans who saved or followed VIP offers or previously purchased an experience.",
  "Repeat buyers":
    "Consider early access for fans with two or more purchases after refunds.",
};
