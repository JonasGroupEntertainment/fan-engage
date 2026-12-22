/** The one read this check needs, so it can be tested without Supabase. */
interface ArtistQuery {
  eq(column: string, value: unknown): ArtistQuery;
  maybeSingle(): PromiseLike<{
    data: { slug: string } | null;
    error: { message: string } | null;
  }>;
}

export interface ArtistReader {
  from(table: "artists"): { select(columns: "slug"): ArtistQuery };
}

/**
 * True when `slug` is a live artist. Check-in points are only given for
 * live artists. Throws when the lookup fails, so a failure never pays out.
 */
export async function isActiveArtist(db: ArtistReader, slug: string): Promise<boolean> {
  const { data, error } = await db
    .from("artists")
    .select("slug")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(`artist lookup failed: ${error.message}`);
  return data !== null;
}
