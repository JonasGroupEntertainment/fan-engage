import { Planning, Follows } from "./demand";
import { interests } from "@/lib/demand-data";
import { Pilot } from "./pilot";
import { collection, margin, channelsForOrders, type Origin } from "@/lib/pilot";
import { createAdminClient } from "@/lib/supabase/admin";
import { readReport } from "@/lib/read-report";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import { assertAdmin } from "@/lib/admin-guard";
import { catalog, orders, enabled } from "@/lib/store-data";
import { kinds, profit, restricted, usd } from "@/lib/store";
import { createDrop, publication, reviewOrder } from "./actions";
import LocalDateTimeField from "@/components/local-datetime-field";
import { LocalTime } from "@/components/local-time";
import { publishPlan } from "@/lib/store-window";
import { PublishTimes } from "./publish-times";

export const dynamic = "force-dynamic";
const field = "mt-1 block w-full rounded-xl bg-slate-950 p-3 text-white";
const button = "rounded-full bg-amber-200 px-4 py-2 font-bold text-black disabled:opacity-40";
const messages: Record<string, string> = {
  photo: "Use a JPEG, PNG or WebP up to 750 KB and no more than four images.",
  window: "Superfan early access needs a selling window longer than 24 hours.",
  invalid:
    "Check dates, prices and inventory. Bundles need at least two lines. VIP requires instructions and an event after sales close.",
  asset: "Upload a valid PDF up to 750 KB. Verify the private bucket is available.",
  draft: "Draft saved privately.",
  closed: "Checkout is disabled.",
  error: "Couldn’t complete this action. Refresh and verify the record.",
  setup:
    "Store setup is not finished. Superfan-only drafts and publishing are unavailable until the latest database update is applied.",
  updated: "Record updated.",
  times: "Tick the box to confirm the access times before publishing.",
  confirm: "Confirm shipment or admission before marking an order complete.",
};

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
  const reserve = products.reduce(
    (sum, p, i) => sum + (!p.offer.active && !stats[i].count ? p.fixed_cost : 0),
    0,
  );
  const db = createAdminClient();
  const visits = rows.some((o) => o.paid_at)
    ? await readReport<Origin>((a, b) =>
        db
          .from("fan_acquisition_visits")
          .select("fan_id,channel,campaign,medium,visited_at", { count: "exact" })
          .eq("community_id", slug)
          .not("fan_id", "is", null)
          .order("id")
          .range(a, b),
      ).catch(() => null)
    : [];
  const channels = visits ? channelsForOrders(slug, products, rows, visits) : null;
  const total = (key: "gross" | "refunds" | "costs" | "net") => stats.reduce((n, r) => n + r[key], 0);
  const now = +new Date();
  const cards = [
    ["Captured", total("gross")],
    ["Refunds", total("refunds")],
    ["Estimated costs", total("costs")],
    ["Projected contribution", total("net")],
  ] as const;
  return (
    <main className="space-y-6 text-sm text-white">
      <header className="space-y-3 rounded-3xl bg-gradient-to-br from-indigo-950 to-slate-950 p-6">
        <p className="uppercase tracking-widest text-cyan-200">{slug} · Lifetime store report</p>
        <h1 className="text-3xl font-bold">Fan commerce</h1>
        <p>{enabled() ? "Checkout enabled · " + process.env.FAN_STORE_MODE : "Checkout off · Drafts only"}</p>
        <Link className="inline-block underline" href={"/artists/" + slug + "/store"}>
          Open member store
        </Link>
      </header>
      {status && Object.hasOwn(messages, status) && <p role="status">{messages[status]}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([name, value]) => (
          <div className="rounded-xl border border-white/20 p-4" key={name}>
            {name}
            <p className="text-xl font-semibold">{usd(value)}</p>
          </div>
        ))}
      </div>
      <p>
        Captured orders include pending shipments and VIP admissions. Projection deducts refunds, estimated unit
        costs and fees for every paid order, and all edition setup budgets including drafts. Excludes overhead and
        taxes. Refunded units stay retired. Fulfilled sales are reported separately
        in <Link href="/admin/analytics/executive" className="underline">Executive Intelligence</Link>.
      </p>
      <p>
        Inactive editions without captures account for {usd(reserve)} in setup budgets. Excluding these, estimated
        contribution is {usd(total("net") + reserve)} · margin {margin(total("net") + reserve, total("gross") - total("refunds"))}.
      </p>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Sales by acquisition campaign</h2>
        <p>Original enrollment source, not the last sales click. Contribution excludes setup and marketing spend.</p>
        {!channels ? (
          <p>Source report unavailable</p>
        ) : !channels.length ? (
          <p>No captured sales yet.</p>
        ) : (
          channels.map((g) => (
            <p className="break-words" key={g.label}>
              {g.label} · {g.count} captured · {usd(g.revenue)} after refunds · {usd(g.contribution)} contribution
            </p>
          ))
        )}
      </section>
      <Follows signals={signals} />
      {slug === "raelynn" && <Pilot />}
      <details
        id="builder"
        key={sample?.kind ?? "blank"}
        open={!!sample}
        className="rounded-2xl border border-white/20 p-5"
      >
        <summary className="cursor-pointer text-lg font-bold">Create a limited edition</summary>
        <form action={createDrop.bind(null, slug)} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label>
            Product type
            <select name="kind" defaultValue={sample?.kind} className={field}>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Title
            <input required maxLength={100} name="title" defaultValue={sample?.title} className={field} />
          </label>
          <label className="sm:col-span-2">
            <input type="checkbox" name="exclusive" defaultChecked={sample?.kind === "vip"} /> Superfan purchase only ·
            Fixed at creation and shown to fans as Superfan only. Requires 7 active days in 90. Premium still required
            for physical items.
          </label>
          <label className="sm:col-span-2">
            Public description · List each bundle component on a separate line
            <textarea
              required
              name="contents"
              defaultValue={sample?.contents}
              rows={3}
              maxLength={1500}
              className={field}
            />
          </label>
          <label>
            Edition size or seats
            <input
              required
              name="units"
              defaultValue={sample?.units}
              type="number"
              min={1}
              max={1000000}
              className={field}
            />
          </label>
          {[
            ["price", "Price including US shipping"],
            ["cost", "Unit cost including delivery"],
            ["fee", "Estimated fees per sale"],
            ["fixed", "Setup budget"],
          ].map(([key, title]) => (
            <label key={key}>
              {title} (USD)
              <input
                required
                name={key}
                defaultValue={sample ? sample[key as "price" | "cost" | "fee" | "fixed"] / 100 : undefined}
                type="number"
                step="0.01"
                min={key === "price" ? 1 : 0}
                max="999999.99"
                className={field}
              />
            </label>
          ))}
          <label>
            Opens (your local time) · Blank for immediate start
            <LocalDateTimeField name="start" className={field} />
          </label>
          <label>
            Sales close (your local time)
            <LocalDateTimeField name="end" required className={field} />
          </label>
          <label>
            VIP event (your local time)
            <LocalDateTimeField name="event" className={field} />
          </label>
          <label>
            Private VIP instructions
            <textarea name="instructions" maxLength={2000} className={field} />
          </label>
          <label>
            Digital edition PDF · 750 KB maximum
            <input type="file" name="asset" accept="application/pdf" className={field} />
          </label>
          <p>
            One unit per member. Bundles reserve a complete prepacked set. Use a separate edition for different sizes.
            Price, supply, contents and dates are fixed at creation.
          </p>
          <button className={button}>Save unpublished draft</button>
        </form>
      </details>
      <h2 className="text-xl font-semibold">Editions and inventory</h2>
      {!products.length && <p>No editions yet.</p>}
      {products.map((p, i) => {
        const a = stats[i];
        const o = p.offer;
        const held = rows.filter((r) => r.offer_id === o.id && r.state === "held").length;
        const hasOrders = rows.some((r) => r.offer_id === o.id);
        const plan = publishPlan(p, hasOrders, now);
        const needsTimeCheck = !o.active && p.early_access;
        return (
          <article className="space-y-2 rounded-2xl border border-white/15 p-4" key={o.id}>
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
            <form className="space-y-2" action={publication.bind(null, slug, o.id, !o.active)}>
              {needsTimeCheck && (
                <PublishTimes plan={plan} hasBeenOnSale={hasOrders || p.first_published_at != null} />
              )}
              {needsTimeCheck && !plan.isWindowTooShort && (
                <label className="block">
                  <input type="checkbox" name="confirm" required /> I have checked these access times
                </label>
              )}
              <button disabled={!o.active && (!enabled() || plan.isWindowTooShort)} className={button}>
                {o.active ? "Pause sales" : "Publish edition"}
              </button>
            </form>
          </article>
        );
      })}
      <h2 className="text-xl font-semibold">Orders and VIP check-in</h2>
      <p>
        Match the order number to the purchaser. For US shipments, use the payment reference to retrieve the address in
        Stripe. Process refunds there and sync the order here.
      </p>
      {!rows.length && <p>No open or paid orders.</p>}
      {rows.map((r) => {
        const item = products.find((p) => p.offer_id === r.offer_id);
        return (
          <article className="space-y-2 break-all rounded-xl border border-white/20 p-4" key={r.id}>
            <strong>
              {item?.offer.title} · {r.state} · {usd(r.amount - r.refund)}
            </strong>
            <p>
              Order {r.id} · <LocalTime iso={r.created_at} />
            </p>
            {r.intent && <p>Stripe {r.intent}</p>}
            {r.session_id && (
              <form className="flex flex-wrap items-center gap-4" action={reviewOrder.bind(null, slug, r.id)}>
                <button name="operation" value="sync" className="underline">
                  Sync payment
                </button>
                {r.state === "paid" && (
                  <>
                    <label>
                      <input type="checkbox" name="confirm" /> Confirm {item?.kind === "vip" ? "VIP admission" : "shipment"}
                    </label>
                    <button name="operation" value="deliver" className={button}>
                      {item?.kind === "vip" ? "Check in" : "Mark shipped"}
                    </button>
                  </>
                )}
              </form>
            )}
          </article>
        );
      })}
    </main>
  );
}
