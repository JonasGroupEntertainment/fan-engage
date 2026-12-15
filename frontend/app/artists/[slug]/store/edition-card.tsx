import Link from "next/link";
import { EditionArt } from "@/components/edition-art";
import { LocalTime } from "@/components/local-time";
import { Gallery } from "@/components/store-gallery";
import { reasons, type Edition } from "@/lib/demand";
import { physical, restricted, usd } from "@/lib/store";
import { enabled } from "@/lib/store-data";
import { generalAccessAt } from "@/lib/store-window";
import { buy } from "./actions";
import type { ShelfItem } from "./shelf";
import { InterestToggle } from "./wishlist";
import { SaleWindow } from "./window";

const button = "rounded-full bg-amber-200 px-5 py-3 font-bold text-black";

type Viewer = {
  slug: string;
  root: string;
  now: number;
  member: boolean;
  /** True when the fan can save products: a member whose wishlist loaded. */
  canSave: boolean;
  saved: Set<string>;
};

function AccessTimes({ p, state }: { p: Edition; state: ShelfItem["state"] }) {
  return (
    <>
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
          <LocalTime iso={generalAccessAt(p.offer.starts_at)} />
        </p>
      )}
    </>
  );
}

function Details({ p }: { p: Edition }) {
  return (
    <>
      <progress
        className="w-full accent-amber-200"
        aria-label="Units available at page load"
        value={p.offer.inventory}
        max={p.units}
      />
      {p.offer.inventory > 0 && p.offer.inventory <= Math.ceil(p.units / 10) && (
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
    </>
  );
}

/** The sale countdown and the one control a fan gets for this product. */
function Purchase({ item, viewer }: { item: ShelfItem; viewer: Viewer }) {
  const { p, state, owned, locked } = item;
  const { slug, root, now, member } = viewer;
  return (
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
  );
}

function EditionCard({ item, viewer }: { item: ShelfItem; viewer: Viewer }) {
  const { p, state, owned, score, photos, alert } = item;
  const { slug, canSave, saved } = viewer;
  return (
    <article className="space-y-3 rounded-3xl border border-white/15 bg-white/5 p-6">
      {score > 0 && (
        <p className="text-sm text-amber-200">
          {alert ? "Drop alert · " : ""}
          {reasons[score]}
        </p>
      )}
      {photos.length ? <Gallery urls={photos} title={p.offer.title} /> : <EditionArt kind={p.kind} />}
      {canSave && !owned && (
        <InterestToggle
          slug={slug}
          target={p.offer_id}
          label={saved.has(p.offer_id) ? "Saved · Remove" : "Save to wishlist"}
          saved={saved}
        />
      )}
      <AccessTimes p={p} state={state} />
      <Details p={p} />
      {state !== "preview" && <Purchase item={item} viewer={viewer} />}
    </article>
  );
}

/** The ranked products this fan may see. */
export function Editions({ ranked, viewer }: { ranked: ShelfItem[]; viewer: Viewer }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {ranked.map((item) => (
        <EditionCard key={item.p.offer_id} item={item} viewer={viewer} />
      ))}
    </div>
  );
}
