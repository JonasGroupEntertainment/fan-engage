import Link from "next/link";
import { margin, type channelsForOrders } from "@/lib/pilot";
import { usd } from "@/lib/store";
import { enabled } from "@/lib/store-data";
import type { StoreTotals } from "@/lib/store-report";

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

export function StoreHeader({ slug }: { slug: string }) {
  return (
    <header className="space-y-3 rounded-3xl bg-gradient-to-br from-indigo-950 to-slate-950 p-6">
      <p className="uppercase tracking-widest text-cyan-200">{slug} · Lifetime store report</p>
      <h1 className="text-3xl font-bold">Fan commerce</h1>
      <p>{enabled() ? "Checkout enabled · " + process.env.FAN_STORE_MODE : "Checkout off · Drafts only"}</p>
      <Link className="inline-block underline" href={"/artists/" + slug + "/store"}>
        Open member store
      </Link>
    </header>
  );
}

export function StatusMessage({ status }: { status?: string }) {
  return <>{status && Object.hasOwn(messages, status) && <p role="status">{messages[status]}</p>}</>;
}

export function Totals({ totals }: { totals: StoreTotals }) {
  const { gross, refunds, costs, net, reserve } = totals;
  const cards = [
    ["Captured", gross],
    ["Refunds", refunds],
    ["Estimated costs", costs],
    ["Projected contribution", net],
  ] as const;
  return (
    <>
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
        contribution is {usd(net + reserve)} · margin {margin(net + reserve, gross - refunds)}.
      </p>
    </>
  );
}

export function Channels({ channels }: { channels: ReturnType<typeof channelsForOrders> | null }) {
  return (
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
  );
}
