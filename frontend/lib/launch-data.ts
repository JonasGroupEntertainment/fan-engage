import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { initial, type Plan, type Result } from "./launch";
export async function readPlan(slug: string) {
  const { data, error } = await createAdminClient()
    .from("artist_launch_plans")
    .select("*")
    .eq("community_id", slug)
    .maybeSingle();
  if (error) throw Error("Launch plan unavailable");
  return (data as Plan | null) ?? initial(slug);
}
export async function results(slug: string) {
  const { data, error } = await createAdminClient().rpc(
    "artist_launch_results",
    { artist_key: slug },
  );
  return error ? null : (data as Result[]);
}
