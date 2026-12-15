import {
  canAdminCommunity,
  type AdminAuthzContext,
  type AdminRole,
} from "./admin-authz.ts";

/**
 * Minimum admin role for each write on the admin analytics pages. The
 * levels follow comparable actions elsewhere in the admin area: content
 * and AI drafting need "editor" (posts, post drafts, moderation), and
 * business settings need "admin" (offers, launch plans, rewards).
 */
export const ANALYTICS_ACTION_MIN_ROLE = {
  publishChallengeNote: "editor",
  setWeeklyGoals: "admin",
  requestAdvisorRanking: "editor",
} as const satisfies Record<string, AdminRole>;

export type AnalyticsAction = keyof typeof ANALYTICS_ACTION_MIN_ROLE;

/** May this admin run `action` for `communityId`? Used to show or hide forms. */
export function canRunAnalyticsAction(
  ctx: AdminAuthzContext | null | undefined,
  communityId: string | null | undefined,
  action: AnalyticsAction,
): boolean {
  return canAdminCommunity(ctx, communityId, ANALYTICS_ACTION_MIN_ROLE[action]);
}
