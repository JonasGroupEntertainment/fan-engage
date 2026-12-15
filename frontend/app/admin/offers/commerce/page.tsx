import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import { assertAdmin } from "@/lib/admin-guard";
import { interests } from "@/lib/demand-data";
import { collection, channelsForOrders, type Origin } from "@/lib/pilot";
import { readReport } from "@/lib/read-report";
import { profit, type Order } from "@/lib/store";
import { catalog, orders } from "@/lib/store-data";
import { storeTotals } from "@/lib/store-report";
import { createAdminClient } from "@/lib/supabase/admin";
import { Builder } from "./builder";
import { Follows } from "./demand";
import { Editions } from "./editions";
import { Orders } from "./order-list";
import { Pilot } from "./pilot";
import { Channels, StatusMessage, StoreHeader, Totals } from "./report";

export const dynamic = "force-dynamic";

/** Where each fan first enrolled. Only read once at least one order has been captured. */
async function acquisitionVisits(slug: string, rows: Order[]) {
  const db = createAdminClient();
  if (!rows.some((o) => o.paid_at)) return [];
  return readReport<Origin>((a, b) =>
    db
      .from("fan_acquisition_visits")
      .select("fan_id,channel,campaign,medium,visited_at", { count: "exact" })
      .eq("community_id", slug)
      .not("fan_id", "is", null)
      .order("id")
      .range(a, b),
  ).catch(() => null);
}

export default async function Commerce({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; concept?: string }>;
}) {
  const ctx = await getAdminContext();
  const slug = ctx?.currentCommunityId;
  if (!ctx || !slug) notFound();
  await assertAdmin({ communityId: slug, minRole: "admin" }, ctx);
  const { status, concept } = await searchParams;
  const sample = slug === "raelynn" ? collection.find((p) => p.kind === concept) : undefined;
  const data = await Promise.all([catalog(slug), orders(slug)]).catch(() => null);
  if (!data) return <p>Store unavailable. Check database setup before launching.</p>;
  const [products, rows] = data;
  const signals = await interests(slug).catch(() => null);
  const stats = products.map((p) => profit(p, rows));
  const visits = await acquisitionVisits(slug, rows);
  const channels = visits ? channelsForOrders(slug, products, rows, visits) : null;
  const now = +new Date();
  return (
    <main className="space-y-6 text-sm text-white">
      <StoreHeader slug={slug} />
      <StatusMessage status={status} />
      <Totals totals={storeTotals(products, stats)} />
      <Channels channels={channels} />
      <Follows signals={signals} />
      {slug === "raelynn" && <Pilot />}
      <Builder key={sample?.kind ?? "blank"} slug={slug} sample={sample} />
      <Editions slug={slug} products={products} stats={stats} rows={rows} signals={signals} now={now} />
      <Orders slug={slug} products={products} rows={rows} />
    </main>
  );
}
