import type { AdminScope } from "./admin-scope.ts";

/**
 * Which community a new promo code belongs to. Pure, so it is unit tested
 * directly. A code for every community is stored with ALL_COMMUNITIES_CODE.
 */
export const ALL_COMMUNITIES_CODE = "*";

/**
 * Super admins choose the community, or every community when they leave
 * it blank. A community's team always creates codes for its own
 * community. Any other scope gets no community, so nothing is created.
 */
export function promoCodeCommunity(
  scope: AdminScope,
  requested: string | null | undefined,
): string | null {
  if (scope.kind === "all") return requested?.trim() || ALL_COMMUNITIES_CODE;
  if (scope.kind === "community" && scope.communityId) return scope.communityId;
  return null;
}
