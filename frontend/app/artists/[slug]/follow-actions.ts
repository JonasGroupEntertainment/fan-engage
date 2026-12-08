"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { asFoundingNumber, foundingClaimAwarded } from "@/lib/analytics/ga";

async function readFoundingNumber(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fanId: string,
  communityId: string,
): Promise<{ ok: true; number: number | null } | { ok: false }> {
  const { data, error } = await supabase
    .from("fan_community_memberships")
    .select("founding_fan_number")
    .eq("fan_id", fanId)
    .eq("community_id", communityId)
    .maybeSingle();
  if (error) return { ok: false };
  return { ok: true, number: asFoundingNumber(data?.founding_fan_number) };
}

export async function toggleFollowAction(
  formData: FormData,
): Promise<{ foundingClaimed: boolean }> {
  const artistSlug = String(formData.get("artist_slug") ?? "").trim();
  const wantFollow = String(formData.get("follow") ?? "true") === "true";
  if (!artistSlug) return { foundingClaimed: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { foundingClaimed: false };

  let foundingClaimed = false;
  if (wantFollow) {
    const before = await readFoundingNumber(supabase, user.id, artistSlug);
    await supabase
      .from("fan_artist_following")
      .upsert(
        { fan_id: user.id, artist_slug: artistSlug },
        // fan_artist_following has no UPDATE policy (0006), so a plain
        // upsert (ON CONFLICT DO UPDATE) fails RLS when the row already
        // exists — common now that 0088 backfills follows from memberships.
        { onConflict: "fan_id,artist_slug", ignoreDuplicates: true },
      );
    const after = await readFoundingNumber(supabase, user.id, artistSlug);
    foundingClaimed =
      before.ok && after.ok && foundingClaimAwarded(before.number, after.number);
  } else {
    await supabase
      .from("fan_artist_following")
      .delete()
      .eq("fan_id", user.id)
      .eq("artist_slug", artistSlug);
  }

  revalidatePath(`/artists/${artistSlug}`);
  revalidatePath(`/artists/${artistSlug}/community`);
  return { foundingClaimed };
}
