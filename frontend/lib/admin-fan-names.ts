import type { createAdminClient } from "@/lib/supabase/admin";
import { chunk, IN_CHUNK } from "@/lib/supabase/page-all";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * First names for the fans an admin page is already showing. Callers pass
 * the fan ids taken from rows they have read under their own scope, so
 * this reads those fans and no others. Throws on a failed read.
 */
export async function loadFanFirstNames(
  admin: AdminClient,
  fanIds: readonly string[],
): Promise<Map<string, string | null>> {
  const ids = [...new Set(fanIds.filter(Boolean))];
  const results = await Promise.all(
    chunk(ids, IN_CHUNK).map((batch) =>
      admin
        .from("fans")
        .select("id,first_name")
        .in("id", batch),
    ),
  );
  const names = new Map<string, string | null>();
  for (const { data, error } of results) {
    if (error) throw new Error(`fans: ${error.message}`);
    for (const fan of data ?? []) {
      names.set(fan.id as string, (fan.first_name as string | null) ?? null);
    }
  }
  return names;
}
