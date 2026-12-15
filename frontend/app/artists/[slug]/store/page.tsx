import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { interests, memberAccess } from "@/lib/demand-data";
import { requirePremiumFeature } from "@/lib/entitlements";
import { kinds } from "@/lib/store";
import { catalog, orders } from "@/lib/store-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Editions } from "./edition-card";
import { Orders } from "./order-card";
import { rankShelf, settledOrders } from "./shelf";
import { AccessNotices, StatusBanner } from "./status-banner";
import { StoreHeader } from "./store-header";
import { Wishlist } from "./wishlist";

export const dynamic = "force-dynamic";

export default async function Store({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ receipt?: string; status?: string }>;
}) {
  const { slug } = await params;
  const { receipt, status } = await searchParams;
  if (isUnpublishedArtistSlug(slug)) notFound();
  const root = "/artists/" + encodeURIComponent(slug);
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login?next=" + encodeURIComponent(root + "/store"));
  const db = createAdminClient();
  const artistFields = "name,active,hero_image,hero_focal_x,hero_focal_y";
  const { data: artist } = await db.from("artists").select(artistFields).eq("slug", slug).maybeSingle();
  if (!artist) notFound();
  const member = await memberAccess(slug, user.id);
  const signals = member ? await interests(slug, user.id).catch(() => null) : [];
  const saved = new Set(signals?.map((s) => s.target));
  const [products, initial, access] = await Promise.all([
    catalog(slug),
    orders(slug, user.id),
    requirePremiumFeature(user.id, slug, "merch_drops"),
  ]);
  const mine = await settledOrders(slug, user.id, initial, receipt);
  const now = +new Date();
  const shopper = { slug, fan: user.id, member, saved, isArtistActive: artist.active, canBuyPhysical: access.allowed };
  const { available, ranked } = await rankShelf(shopper, products, mine, now);
  const unavailable = [...saved].filter((t) => !kinds.some((k) => k === t) && !available.some((p) => p.offer_id === t));
  const viewer = { slug, root, now, member, canSave: !!(member && signals), saved };
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-5 py-10 text-white">
      <Link href={root} className="text-cyan-200">
        ← {artist.name}
      </Link>
      <StoreHeader artist={artist} />
      {member && signals && <Wishlist slug={slug} saved={saved} unavailable={unavailable} ranked={ranked} />}
      {!signals && <p role="status">Wishlist temporarily unavailable.</p>}
      {status && <StatusBanner status={status} slug={slug} />}
      <AccessNotices root={root} member={member} canBuyPhysical={access.allowed} hasEditions={!!available.length} />
      <Editions ranked={ranked} viewer={viewer} />
      <h2 className="text-xl font-bold">Your orders</h2>
      <Orders slug={slug} root={root} mine={mine} products={products} />
    </main>
  );
}
