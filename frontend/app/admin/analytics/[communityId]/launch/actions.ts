"use server";
import { authorizeAdmin } from "@/lib/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { parsePlan } from "@/lib/launch";
export async function savePlan(slug: string, form: FormData) {
  if (
    !slug ||
    isUnpublishedArtistSlug(slug) ||
    !(await authorizeAdmin({ communityId: slug, minRole: "admin" })).ok
  )
    notFound();
  const db = createAdminClient(),
    root = "/admin/analytics/" + encodeURIComponent(slug);
  const { data: artist } = await db
    .from("artists")
    .select("slug")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (!artist) notFound();
  const plan = parsePlan(slug, form);
  if (!plan) redirect(root + "/launch?state=invalid");
  const row = { ...plan, revision: crypto.randomUUID() };
  const q = db.from("artist_launch_plans");
  const { data, error } = await (
    plan.revision
      ? q.update(row).eq("community_id", slug).eq("revision", plan.revision)
      : q.insert(row)
  )
    .select("revision")
    .maybeSingle();
  if (error || !data)
    redirect(
      root +
        "/launch?state=" +
        (!error || error.code === "23505" ? "conflict" : "error"),
    );
  revalidatePath(root + "/launch");
  revalidatePath(root + "/intelligence");
  revalidatePath("/admin/analytics/executive");
  redirect(root + "/launch?state=saved");
}
