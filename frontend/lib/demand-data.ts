import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { readReport } from "@/lib/read-report";
import { phase, type Interest } from "./demand";
import { catalog, orders, enabled } from "./store-data";
import { restricted, physical } from "./store";
import { superfan } from "./store-access";
import { requirePremiumFeature } from "@/lib/entitlements";

export function interests(slug: string, fan?: string) {
  const db = createAdminClient();
  return readReport<Interest>((a, b) => {
    const q = db
      .from("store_interest")
      .select("fan_id,community_id,target", { count: "exact" })
      .eq("community_id", slug);
    return (fan ? q.eq("fan_id", fan) : q)
      .order("fan_id")
      .order("target")
      .range(a, b);
  });
}
export async function memberAccess(slug: string, fan: string) {
  const db = createAdminClient();
  const [m, f, a] = await Promise.all([
    db
      .from("fan_community_memberships")
      .select("fan_id")
      .eq("community_id", slug)
      .eq("fan_id", fan)
      .eq("status", "active")
      .maybeSingle(),
    db
      .from("fans")
      .select("id")
      .eq("id", fan)
      .eq("suspended", false)
      .maybeSingle(),
    db
      .from("artists")
      .select("slug")
      .eq("slug", slug)
      .eq("active", true)
      .maybeSingle(),
  ]);
  return !!(m.data && f.data && a.data);
}
export async function alerts(slug: string, fan: string) {
  if (!enabled() || !(await memberAccess(slug, fan))) return 0;
  const saved = new Set((await interests(slug, fan))?.map((s) => s.target));
  if (!saved.size) return 0;
  const [items, mine, access, star] = await Promise.all([
    catalog(slug),
    orders(slug, fan),
    requirePremiumFeature(fan, slug, "merch_drops"),
    superfan(slug, fan),
  ]);
  const now = Date.now();
  return items.filter((p) => {
    const state = phase(p, now);
    return (
      (saved.has(p.kind) || saved.has(p.offer_id)) &&
      p.offer.inventory > 0 &&
      !mine.some((o) => o.offer_id === p.offer_id) &&
      (!physical(p.kind) || access.allowed) &&
      (state === "open" || state === "early") &&
      (!(restricted(p.offer.title) || state === "early") || star)
    );
  }).length;
}
export async function gallery(paths: string[], slug: string, id: string) {
  if (!paths?.length) return [];
  const safe = paths
    .filter(
      (path) => path.startsWith(slug + "/" + id + "/") && !path.includes(".."),
    )
    .slice(0, 4);
  if (!safe.length) return [];
  const { data } = await createAdminClient()
    .storage.from("store-gallery")
    .createSignedUrls(safe, 3600);
  return data?.flatMap((row) => (row.signedUrl ? [row.signedUrl] : [])) ?? [];
}
