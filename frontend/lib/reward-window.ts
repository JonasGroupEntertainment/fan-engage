import { dropPhase, type DropTimingFields } from "./drops/index.ts";

export function rewardWindowLabel(reward: DropTimingFields & { stock: number | null }, now: Date | null) {
  if (reward.stock !== null && reward.stock <= 0) return "Sold out";
  if (!reward.is_drop) return null;
  if (!now) return "Checking availability";
  const phase = dropPhase(reward, now);
  if (phase === "upcoming") return "Coming soon";
  if (phase === "expired") return "Ended";
  return null;
}
