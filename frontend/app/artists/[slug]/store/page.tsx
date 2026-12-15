import Image from "next/image";
import { Gallery } from "@/components/store-gallery";
import { gallery, interests, memberAccess } from "@/lib/demand-data";
import { categories, phase, priority, reasons, day } from "@/lib/demand";
import { kinds } from "@/lib/store";
import { SaleWindow } from "./window";
import { LocalTime } from "@/components/local-time";
import { EditionArt } from "@/components/edition-art";
import { superfan } from "@/lib/store-access";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { requirePremiumFeature } from "@/lib/entitlements";
import { enabled, catalog, orders } from "@/lib/store-data";
import { restricted, usd, physical, paidState } from "@/lib/store";
import { reconcile } from "@/lib/store-stripe";
import { buy, resume, saveInterest } from "./actions";

export const dynamic = "force-dynamic";
const button = "rounded-full bg-amber-200 px-5 py-3 font-bold text-black";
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
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login?next=" + encodeURIComponent(root + "/store"));
  const db = createAdminClient();
  const { data: artist } = await db
    .from("artists")
    .select("name,active,hero_image,hero_focal_x,hero_focal_y")
    .eq("slug", slug)
    .maybeSingle();
  if (!artist) notFound();
  const member = await memberAccess(slug, user.id);
  const signals = member
    ? await interests(slug, user.id).catch(() => null)
    : [];
  const saved = new Set(signals?.map((s) => s.target));
  const [products, initial, access] = await Promise.all([
    catalog(slug),
    orders(slug, user.id),
    requirePremiumFeature(user.id, slug, "merch_drops"),
  ]);
  const pending = initial.find((o) => o.id === receipt && o.state === "held");
  if (pending?.session_id)
    await reconcile(pending.session_id).catch(() => null);
  const mine = pending ? await orders(slug, user.id) : initial;
  const now = +new Date();
  const available = products.filter(
    (p) =>
      artist.active &&
      phase(p, now) !== "hidden" &&
      (!physical(p.kind) || access.allowed),
  );
  const unlocked =
    available.length && member
      ? await superfan(slug, user.id).catch(() => false)
      : false;
  const past = new Set(
    products
      .filter((p) =>
        mine.some((o) => o.offer_id === p.offer_id && paidState(o)),
      )
      .map((p) => p.kind),
  );
  const ranked = await Promise.all(
    available.map(async (p) => {
      const state = phase(p, now);
      const owned = mine.some((o) => o.offer_id === p.offer_id);
      const locked =
        (state === "early" || restricted(p)) && !unlocked;
      const score =
        owned || !p.offer.inventory ? -1 : priority(p, saved, past, unlocked);
      const alert =
        member &&
        enabled() &&
        !owned &&
        !locked &&
        p.offer.inventory > 0 &&
        (state === "open" || state === "early") &&
        (saved.has(p.kind) || saved.has(p.offer_id));
      return {
        p,
        state,
        owned,
        locked,
        score,
        alert,
        photos: await gallery(p.photos, slug, p.offer_id),
      };
    }),
  );
  ranked.sort((a, b) => Number(b.alert) - Number(a.alert) || b.score - a.score);
  const toggle = (target: string, label: string) => (
    <form
      key={target}
      action={saveInterest.bind(null, slug, target, !saved.has(target))}
    >
      <button
        aria-pressed={saved.has(target)}
        className="rounded-full border border-white/30 px-4 py-2 text-sm aria-pressed:bg-amber-100 aria-pressed:text-black"
      >
        {saved.has(target) ? "✓ " : "+ "}
        {label}
      </button>
    </form>
  );
  const unavailable = [...saved].filter(
    (t) =>
      !kinds.some((k) => k === t) && !available.some((p) => p.offer_id === t),
  );
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-5 py-10 text-white">
      <Link href={root} className="text-cyan-200">
        ← {artist.name}
      </Link>
      <header className="relative isolate flex min-h-72 flex-col justify-end overflow-hidden rounded-3xl border border-amber-100/20 bg-gradient-to-br from-[#522136] via-[#301b45] to-[#10162a] p-7">
        {artist.hero_image && (
          <Image
            unoptimized
            fill
            alt=""
            src={artist.hero_image}
            style={{
              objectPosition:
                (artist.hero_focal_x ?? 50) +
                "% " +
                (artist.hero_focal_y ?? 50) +
                "%",
            }}
            className="-z-20 object-cover"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/50 to-transparent" />
        <p className="text-xs uppercase tracking-[.25em] text-amber-200">
          {artist.name} · Fan store
        </p>
        <h1 className="my-3 text-3xl font-bold">Limited editions</h1>
        {enabled() ? (
          <p>
            One per member per edition. Checkout holds your item for up to 35
            minutes. All prices in USD.
          </p>
        ) : (
          <p>Checkout is closed. Previous purchases remain below.</p>
        )}
      </header>
      {member && signals && (
        <section className="space-y-3 rounded-3xl border border-white/15 bg-white/5 p-5">
          <h2 className="text-xl font-semibold">What would you love to see?</h2>
          <p>
            Follow a category or save an edition for alerts here and in Rewards.
            Tap again to remove. No payment, reservation or email signup.
          </p>
          <div className="flex flex-wrap gap-2">
            {kinds.map((k) => toggle(k, categories[k]))}
          </div>
          {unavailable.map((id, i) =>
            toggle(id, "Remove unavailable save " + (i + 1)),
          )}
          {ranked.some((x) => x.alert) && (
            <p className="font-bold text-amber-200">
              Available now ·{" "}
              {ranked
                .filter((x) => x.alert)
                .map((x) => x.p.offer.title)
                .join(" · ")}
            </p>
          )}
        </section>
      )}
      {!signals && <p role="status">Wishlist temporarily unavailable.</p>}
      {status && (
        <p role="status">
          {status === "interest"
            ? "Unable to update your wishlist. Please retry."
            : status === "held"
              ? "Checkout paused. Resume or release your hold below."
              : status === "failed"
                ? "Checkout could not be confirmed. Check your orders before retrying. Unlinked holds release automatically."
                : status === "error"
                  ? "Something went wrong. Please try again."
                  : status === "adult"
                    ? "Store purchases are for fans 18 and older."
                    : status === "birthdate"
                      ? "Store purchases are for fans 18 and older. Add your date of birth to continue."
                      : "This item is unavailable. Check for an existing order below."}
          {status === "birthdate" && (
            <>
              {" "}
              <Link
                className="underline"
                href={"/premium?age=required&c=" + encodeURIComponent(slug)}
              >
                Add date of birth
              </Link>
            </>
          )}
        </p>
      )}
      {!member && (
        <Link className="underline" href={root}>
          Join this artist’s community to shop
        </Link>
      )}
      {!access.allowed && (
        <Link className="block underline" href="/premium">
          Physical merchandise requires Premium
        </Link>
      )}
      {!available.length && <p>No editions available to you right now.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {ranked.map(({ p, state, owned, locked, score, photos, alert }) => (
          <article
            key={p.offer_id}
            className="space-y-3 rounded-3xl border border-white/15 bg-white/5 p-6"
          >
            {score > 0 && (
              <p className="text-sm text-amber-200">
                {alert ? "Drop alert · " : ""}
                {reasons[score]}
              </p>
            )}
            {photos.length ? (
              <Gallery urls={photos} title={p.offer.title} />
            ) : (
              <EditionArt kind={p.kind} />
            )}
            {member &&
              signals &&
              !owned &&
              toggle(
                p.offer_id,
                saved.has(p.offer_id) ? "Saved · Remove" : "Save to wishlist",
              )}
            {state === "preview" && <p>Preview only · Sale date unconfirmed</p>}
            {state === "upcoming" && (
              <p>
                {p.early_access ? "Superfans first" : "Opens"} ·{" "}
                <LocalTime iso={p.offer.starts_at} />
              </p>
            )}
            {p.early_access && state !== "open" && state !== "preview" && (
              <p>
                General access ·{" "}
                <LocalTime
                  iso={new Date(
                    Date.parse(p.offer.starts_at) + day,
                  ).toISOString()}
                />
              </p>
            )}
            <progress
              className="w-full accent-amber-200"
              aria-label="Units available at page load"
              value={p.offer.inventory}
              max={p.units}
            />
            {p.offer.inventory > 0 &&
              p.offer.inventory <= Math.ceil(p.units / 10) && (
                <p>Final 10% available at last refresh</p>
              )}
            <p className="text-xs uppercase tracking-widest text-amber-200">
              {p.kind} · {p.offer.inventory} of {p.units} left
              {restricted(p) && " · Superfan only"}
            </p>
            <h2 className="break-words text-xl font-bold">
              {p.offer.title} · {usd(p.offer.price_cents)}
            </h2>
            <p className="whitespace-pre-wrap break-words">{p.contents}</p>
            {physical(p.kind) && <p>US shipping included</p>}
            {p.event_at && (
              <p>
                Event · <LocalTime iso={p.event_at} />
              </p>
            )}
            {state !== "preview" && (
              <>
                <p className="text-sm text-white/70">
                  Ends <LocalTime iso={p.offer.ends_at} />
                </p>
                <SaleWindow initial={now} end={p.offer.ends_at}>
                  {owned ? (
                    "See your orders"
                  ) : !p.offer.inventory ? (
                    "Sold out"
                  ) : state === "upcoming" ? (
                    "Coming soon"
                  ) : !enabled() || !member ? (
                    "Checkout unavailable"
                  ) : locked ? (
                    <Link className="underline" href={root + "/challenges"}>
                      Superfan access · Participate on 7 days in 90 to unlock
                    </Link>
                  ) : (
                    <form action={buy.bind(null, slug, p.offer_id)}>
                      <button className={button}>Continue to Stripe</button>
                    </form>
                  )}
                </SaleWindow>
              </>
            )}
          </article>
        ))}
      </div>
      <h2 className="text-xl font-bold">Your orders</h2>
      {!mine.length && <p>No orders yet.</p>}
      {mine.map((o) => {
        const p = products.find((item) => item.offer_id === o.offer_id);
        if (!p) return null;
        return (
          <article
            key={o.id}
            className="space-y-3 rounded-2xl border border-white/20 p-5"
          >
            <h3 className="font-semibold">
              {p.offer.title} · {o.state} · {usd(o.amount - o.refund)}
            </h3>
            <p className="break-all text-xs">Order {o.id}</p>
            {o.refund > 0 && <p>Refunded {usd(o.refund)}</p>}
            {o.state === "held" &&
              (o.session_id ? (
                <div className="flex flex-wrap gap-3">
                  <form action={resume.bind(null, slug, o.id, false)}>
                    <button className={button}>Check payment or resume</button>
                  </form>
                  <form action={resume.bind(null, slug, o.id, true)}>
                    <button className="py-3 underline">Release hold</button>
                  </form>
                </div>
              ) : (
                <p>Waiting for checkout confirmation.</p>
              ))}
            {paidState(o) && p.kind === "digital" && (
              <a
                className="inline-block rounded-full bg-cyan-100 px-4 py-2 text-black"
                href={root + "/store/download/" + o.id}
              >
                Download purchase
              </a>
            )}
            {paidState(o) && p.kind === "vip" && (
              <>
                {p.event_at && (
                  <p>
                    <LocalTime iso={p.event_at} />
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words">{p.delivery}</p>
                <p>
                  {o.delivered_at
                    ? "Checked in"
                    : "Show your order number at check-in."}
                </p>
              </>
            )}
            {paidState(o) && physical(p.kind) && (
              <p>{o.delivered_at ? "Shipped" : "Preparing for shipment"}</p>
            )}
          </article>
        );
      })}
    </main>
  );
}
