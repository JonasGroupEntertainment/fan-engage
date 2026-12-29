import { createAdminClient } from "@/lib/supabase/admin";
import { scopedTo, type AdminReadScope, type AdminScope } from "@/lib/admin-scope";

/**
 * Reads behind /admin/fans. Each one takes the caller's scope
 * (lib/admin-scope.ts): super admins read every community, an artist's
 * team reads its own. A fan belongs to a community through a row in
 * fan_community_memberships, which also holds the points and tier the
 * fan has in that community.
 */

type AdminClient = ReturnType<typeof createAdminClient>;
type ReadResult<Row> = { data: Row[] | null; error: { message: string } | null };
type Membership = { total_points: number; current_tier: string };

export type AdminFanRow = {
  id: string;
  email: string | null;
  first_name: string | null;
  current_tier: string;
  total_points: number;
  created_at: string;
};

export type AdminFanProfile = {
  id: string;
  email: string | null;
  first_name: string | null;
  avatar_url: string | null;
  city: string | null;
  suspended: boolean | null;
  current_tier: string;
  total_points: number | null;
};

type MembershipFanRow = {
  fan_id: string;
  total_points: number;
  current_tier: string;
  joined_at: string;
  fans: FanContact | FanContact[] | null;
};
type FanContact = { email: string | null; first_name: string | null };
type BadgeMeta = { slug: string; name: string | null; icon: string | null; category: string | null };

export type AdminFanDetail = {
  fan: AdminFanProfile;
  ledger: Array<{ delta: number; source: string; source_ref: string | null; note: string | null; created_at: string }>;
  badges: Array<{ badge_slug: string; earned_at: string; badges: BadgeMeta | BadgeMeta[] | null }>;
  posts: Array<{ id: string; artist_slug: string; kind: string; body: string | null; created_at: string }>;
  comments: Array<{ id: string; post_id: string; body: string; created_at: string }>;
  entries: Array<{ id: string; post_id: string; body: string | null; created_at: string }>;
  referrals: Array<{ id: string }>;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAN_LIST_COLUMNS = "id,email,first_name,current_tier,total_points,created_at";
const FAN_PROFILE_COLUMNS = "id,email,first_name,avatar_url,city,suspended,current_tier,total_points";
const DEFAULT_FAN_LIST_LIMIT = 50;
const LEDGER_LIMIT = 50;
const ACTIVITY_LIMIT = 20;

function rowsOrThrow<Row>(table: string, result: ReadResult<unknown>): Row[] {
  if (result.error) throw new Error(`${table}: ${result.error.message}`);
  return (result.data ?? []) as Row[];
}

function toFanRow(row: MembershipFanRow): AdminFanRow {
  const contact = Array.isArray(row.fans) ? row.fans[0] : row.fans;
  return {
    id: row.fan_id,
    email: contact?.email ?? null,
    first_name: contact?.first_name ?? null,
    current_tier: row.current_tier,
    total_points: row.total_points,
    created_at: row.joined_at,
  };
}

/** One community's fans, with the points and tier they hold there. */
async function listCommunityFans(admin: AdminClient, communityId: string, limit: number): Promise<AdminFanRow[]> {
  const result = await admin
    .from("fan_community_memberships")
    .select("fan_id,total_points,current_tier,joined_at,fans!inner(email,first_name)")
    .eq("community_id", communityId)
    .order("total_points", { ascending: false })
    .limit(limit);
  return rowsOrThrow<MembershipFanRow>("fan_community_memberships", result).map(toFanRow);
}

/** Top fans by points for the caller's scope. Throws on a failed read. */
export async function listTopFans(scope: AdminScope, limit = DEFAULT_FAN_LIST_LIMIT): Promise<AdminFanRow[]> {
  if (scope.kind === "none") return [];
  const admin = createAdminClient();
  if (scope.kind === "community") return listCommunityFans(admin, scope.communityId, limit);
  if (scope.kind !== "all") throw new Error("listTopFans: unknown admin scope");
  const result = await admin
    .from("fans")
    .select(FAN_LIST_COLUMNS)
    .order("total_points", { ascending: false })
    .limit(limit);
  return rowsOrThrow<AdminFanRow>("fans", result);
}

async function loadMembership(admin: AdminClient, fanId: string, communityId: string): Promise<Membership | null> {
  const { data, error } = await admin
    .from("fan_community_memberships")
    .select("total_points,current_tier")
    .eq("fan_id", fanId)
    .eq("community_id", communityId)
    .maybeSingle();
  if (error) throw new Error(`fan_community_memberships: ${error.message}`);
  return (data as Membership | null) ?? null;
}

async function loadProfile(admin: AdminClient, id: string): Promise<AdminFanProfile | null> {
  const { data, error } = await admin.from("fans").select(FAN_PROFILE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`fans: ${error.message}`);
  return (data as AdminFanProfile | null) ?? null;
}

/**
 * The fan as the caller's scope sees them. For one community the fan must
 * be a member of it, and the points and tier shown are that community's.
 */
async function loadScopedProfile(admin: AdminClient, id: string, scope: AdminReadScope): Promise<AdminFanProfile | null> {
  if (scope.kind === "all") return loadProfile(admin, id);
  const membership = await loadMembership(admin, id, scope.communityId);
  if (!membership) return null;
  const profile = await loadProfile(admin, id);
  return profile ? { ...profile, ...membership } : null;
}

async function loadActivity(admin: AdminClient, id: string, scope: AdminReadScope): Promise<Omit<AdminFanDetail, "fan">> {
  const [ledger, badges, posts, comments, entries, referrals] = await Promise.all([
    scopedTo(
      admin.from("points_ledger").select("delta,source,source_ref,note,created_at").eq("fan_id", id),
      "community_id",
      scope,
    )
      .order("created_at", { ascending: false })
      .limit(LEDGER_LIMIT),
    scopedTo(
      admin.from("fan_badges").select("badge_slug,earned_at,badges(slug,name,icon,category)").eq("fan_id", id),
      "community_id",
      scope,
    ),
    scopedTo(
      admin.from("community_posts").select("id,artist_slug,kind,body,created_at").eq("author_id", id),
      "artist_slug",
      scope,
    )
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT),
    scopedTo(
      admin
        .from("community_comments")
        .select("id,post_id,body,created_at,community_posts!inner(artist_slug)")
        .eq("author_id", id),
      "community_posts.artist_slug",
      scope,
    )
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT),
    scopedTo(
      admin
        .from("community_challenge_entries")
        .select("id,post_id,body,created_at,community_posts!inner(artist_slug)")
        .eq("fan_id", id),
      "community_posts.artist_slug",
      scope,
    )
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT),
    scopedTo(admin.from("referrals").select("id").eq("referrer_id", id), "community_id", scope),
  ]);
  return {
    ledger: rowsOrThrow("points_ledger", ledger),
    badges: rowsOrThrow("fan_badges", badges),
    posts: rowsOrThrow("community_posts", posts),
    comments: rowsOrThrow("community_comments", comments),
    entries: rowsOrThrow("community_challenge_entries", entries),
    referrals: rowsOrThrow("referrals", referrals),
  };
}

/**
 * One fan for the detail page, or null when the fan does not exist or is
 * not in the caller's scope. Throws on a failed read.
 */
export async function loadFanDetail(id: string, scope: AdminScope): Promise<AdminFanDetail | null> {
  if (scope.kind === "none") return null;
  if (!UUID_PATTERN.test(id)) return null;
  const admin = createAdminClient();
  const fan = await loadScopedProfile(admin, id, scope);
  if (!fan) return null;
  return { fan, ...(await loadActivity(admin, id, scope)) };
}
