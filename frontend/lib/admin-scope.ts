import type { AdminContext } from "@/lib/admin";

/**
 * Which communities an admin's lists and detail pages cover. Pure, so it
 * is unit tested directly. Every admin read takes a scope.
 */

export type AdminScopeContext = Pick<
  AdminContext,
  "isSuperAdmin" | "communities" | "currentCommunityId"
>;

/** A scope a query can run under. */
export type AdminReadScope =
  | { kind: "all" }
  | { kind: "community"; communityId: string };

/** `none` means the loader returns nothing without reading. */
export type AdminScope = AdminReadScope | { kind: "none" };

/**
 * Super admins cover every community. Everyone else covers the community
 * they are working in, and only when they hold a grant for it. Anything
 * else (no context, no current community) covers nothing.
 */
export function adminCommunityScope(ctx: AdminScopeContext | null | undefined): AdminScope {
  if (!ctx) return { kind: "none" };
  if (ctx.isSuperAdmin) return { kind: "all" };
  const communityId = ctx.currentCommunityId;
  if (!communityId) return { kind: "none" };
  if (!ctx.communities.includes(communityId)) return { kind: "none" };
  return { kind: "community", communityId };
}

/**
 * The community an admin with one or more grants is working in: their
 * saved choice when it is one of their own, otherwise the first grant.
 */
export function pickActiveCommunity(
  communities: readonly string[],
  savedChoice: string | null | undefined,
): string | null {
  if (communities.length === 0) return null;
  if (savedChoice && communities.includes(savedChoice)) return savedChoice;
  return communities[0];
}

type EqFilter = { eq(column: string, value: string): unknown };

/**
 * Add the community filter on `column` unless the scope is every
 * community. `query` is a Supabase filter builder; it is not constrained
 * in the signature because the builder's own types are too deep to match
 * against. A filter builder returns itself from eq(), so the type is kept.
 */
export function scopedTo<Query>(query: Query, column: string, scope: AdminReadScope): Query {
  if (scope.kind === "all") return query;
  if (scope.kind !== "community" || !scope.communityId) {
    throw new Error("scopedTo: unknown admin scope");
  }
  return (query as EqFilter).eq(column, scope.communityId) as Query;
}
