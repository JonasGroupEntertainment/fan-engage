import Link from "next/link";
import { notFound } from "next/navigation";
import { authorizeAdmin } from "@/lib/admin-guard";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadValue } from "@/lib/fan-value-load";
import { segments } from "@/lib/fan-value";
import Report from "./report";
import { panel } from "./styles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fan lifetime value" };

function Unavailable({ root }: { root: string }) {
  return (
    <main className={panel}>
      <h1>Fan value unavailable</h1>
      <p>
        One or more data sources could not be verified. Totals are withheld.
      </p>
      <Link href={root + "/intelligence"}>Back to artist intelligence</Link>
    </main>
  );
}

export default async function Value({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ segment?: string; page?: string; consent?: string }>;
}) {
  const { communityId: slug } = await params;
  if (
    !slug ||
    isUnpublishedArtistSlug(slug) ||
    !(await authorizeAdmin({ communityId: slug, minRole: "admin" })).ok
  )
    notFound();
  const { data: artist } = await createAdminClient()
    .from("artists")
    .select("name")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (!artist) notFound();
  const root = "/admin/analytics/" + encodeURIComponent(slug);
  const data = await loadValue(slug).catch(() => null);
  if (!data) return <Unavailable root={root} />;
  const q = await searchParams;
  return (
    <Report
      artistName={artist.name}
      root={root}
      data={data}
      segment={segments.find((k) => k === q.segment) ?? segments[0]}
      consent={q.consent === "yes"}
      requestedPage={q.page}
    />
  );
}
