import { createAdminClient } from "@/lib/supabase/admin";
import { scopedTo, type AdminScope } from "@/lib/admin-scope";

export type ApplicationStatus =
  | "pending"
  | "in_review"
  | "approved"
  | "rejected"
  | "waitlisted";

export interface ArtistApplication {
  id: string;
  status: ApplicationStatus;
  display_name: string;
  slug_suggestion: string | null;
  tagline: string | null;
  bio: string | null;
  hero_image: string | null;
  social: { label: string; href: string }[];
  contact_name: string;
  contact_email: string;
  contact_phone: string | null;
  genres: string[] | null;
  manager_name: string | null;
  manager_email: string | null;
  distribution: string | null;
  monthly_listeners: number | null;
  upcoming_tour: string | null;
  founder_tier_interest: boolean | null;
  expected_launch_date: string | null;
  referral_source: string | null;
  community_pitch: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  approved_slug: string | null;
  approved_artist_id: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Applications for the caller's scope (lib/admin-scope.ts), newest first.
 * An application belongs to a community once it is approved, through
 * `approved_slug`. Throws on a failed read.
 */
export async function listApplications(scope: AdminScope): Promise<ArtistApplication[]> {
  if (scope.kind === "none") return [];
  const { data, error } = await scopedTo(
    createAdminClient().from("applications").select("*"),
    "approved_slug",
    scope,
  ).order("created_at", { ascending: false });
  if (error) throw new Error(`applications: ${error.message}`);
  return (data ?? []) as ArtistApplication[];
}

/** One application, or null when it does not exist or is not in the caller's scope. */
export async function getApplication(
  id: string,
  scope: AdminScope,
): Promise<ArtistApplication | null> {
  if (scope.kind === "none") return null;
  const { data, error } = await scopedTo(
    createAdminClient().from("applications").select("*").eq("id", id),
    "approved_slug",
    scope,
  ).maybeSingle();
  if (error) throw new Error(`applications: ${error.message}`);
  return (data as ArtistApplication | null) ?? null;
}
