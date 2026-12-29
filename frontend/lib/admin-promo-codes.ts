import { createAdminClient } from "@/lib/supabase/admin";
import { chunk, IN_CHUNK } from "@/lib/supabase/page-all";
import { scopedTo, type AdminScope } from "@/lib/admin-scope";

/**
 * Reads behind /admin/promo-codes. A code belongs to the community in
 * promo_codes.community_id; a code for every community is stored with
 * "*". Super admins read every code, a community's team reads the codes
 * that belong to its community.
 */

type AdminClient = ReturnType<typeof createAdminClient>;

export type AdminPromoCode = {
  id: string;
  code: string;
  description: string | null;
  grants_tier: string;
  community_id: string;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  active: boolean;
  created_at: string;
  /** Redemptions recorded for this code. */
  used: number;
};

const PROMO_CODE_COLUMNS =
  "id, code, description, grants_tier, community_id, max_uses, uses_count, expires_at, active, created_at";

/** Redemption counts for the given codes, keyed by code id. */
async function countRedemptions(admin: AdminClient, codeIds: readonly string[]): Promise<Map<string, number>> {
  const results = await Promise.all(
    chunk(codeIds, IN_CHUNK).map((batch) =>
      admin.from("promo_code_redemptions").select("promo_code_id").in("promo_code_id", batch),
    ),
  );
  const counts = new Map<string, number>();
  for (const { data, error } of results) {
    if (error) throw new Error(`promo_code_redemptions: ${error.message}`);
    for (const row of data ?? []) {
      const id = row.promo_code_id as string;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

/** Promo codes for the caller's scope, newest first. Throws on a failed read. */
export async function listPromoCodes(scope: AdminScope): Promise<AdminPromoCode[]> {
  if (scope.kind === "none") return [];
  const admin = createAdminClient();
  const { data, error } = await scopedTo(
    admin.from("promo_codes").select(PROMO_CODE_COLUMNS),
    "community_id",
    scope,
  ).order("created_at", { ascending: false });
  if (error) throw new Error(`promo_codes: ${error.message}`);
  const codes = (data ?? []) as Array<Omit<AdminPromoCode, "used">>;
  const used = await countRedemptions(admin, codes.map((code) => code.id));
  return codes.map((code) => ({ ...code, used: used.get(code.id) ?? 0 }));
}
