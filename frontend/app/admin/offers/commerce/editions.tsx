import { LocalTime } from "@/components/local-time";
import type { Edition, Interest } from "@/lib/demand";
import { restricted, usd, type Order } from "@/lib/store";
import { enabled } from "@/lib/store-data";
import type { EditionStats } from "@/lib/store-report";
import { publishPlan, type PublishPlan } from "@/lib/store-window";
import { publication } from "./actions";
import { Planning } from "./demand";
import { PublishTimes } from "./publish-times";
import { button } from "./styles";

type Shared = { slug: string; rows: Order[]; signals: Interest[] | null; now: number };

function PublishForm({
  slug,
  p,
  plan,
  hasOrders,
}: {
  slug: string;
  p: Edition;
  plan: PublishPlan;
  hasOrders: boolean;
}) {
  const o = p.offer;
  const needsTimeCheck = !o.active && p.early_access;
  return (
    <form className="space-y-2" action={publication.bind(null, slug, o.id, !o.active)}>
      {needsTimeCheck && <PublishTimes plan={plan} hasBeenOnSale={hasOrders || p.first_published_at != null} />}
      {needsTimeCheck && !plan.isWindowTooShort && (
        <label className="block">
          <input type="checkbox" name="confirm" required /> I have checked these access times
        </label>
      )}
      <button disabled={!o.active && (!enabled() || plan.isWindowTooShort)} className={button}>
        {o.active ? "Pause sales" : "Publish edition"}
      </button>
    </form>
  );
}

function EditionCard({ slug, rows, signals, now, p, a }: Shared & { p: Edition; a: EditionStats }) {
  const o = p.offer;
  const held = rows.filter((r) => r.offer_id === o.id && r.state === "held").length;
  const hasOrders = rows.some((r) => r.offer_id === o.id);
  const plan = publishPlan(p, hasOrders, now);
  return (
    <article className="space-y-2 rounded-2xl border border-white/15 p-4">
      <h3 className="font-bold">
        {o.title} · {p.kind} · {usd(o.price_cents)}
        {restricted(p) && " · Superfan only"}
      </h3>
      <p>
        {o.active ? "Published" : "Offline"} · <LocalTime iso={o.starts_at} /> to <LocalTime iso={o.ends_at} />
      </p>
      <p className="whitespace-pre-wrap">{p.contents}</p>
      <p>
        {o.inventory} remaining / {p.units} · {held} held · {a.count} paid including refunds
      </p>
      <p>
        Captured {usd(a.gross)} · Refunds {usd(a.refunds)} · Costs {usd(a.costs)} · Contribution {usd(a.net)}
      </p>
      <Planning p={p} rows={rows} signals={signals} />
      <PublishForm slug={slug} p={p} plan={plan} hasOrders={hasOrders} />
    </article>
  );
}

/** Every edition with its inventory, results and publish control. `stats[i]` belongs to `products[i]`. */
export function Editions({ products, stats, ...shared }: Shared & { products: Edition[]; stats: EditionStats[] }) {
  return (
    <>
      <h2 className="text-xl font-semibold">Editions and inventory</h2>
      {!products.length && <p>No editions yet.</p>}
      {products.map((p, i) => (
        <EditionCard key={p.offer.id} p={p} a={stats[i]} {...shared} />
      ))}
    </>
  );
}
