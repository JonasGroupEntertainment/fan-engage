import Link from "next/link";
import { authorizeAdmin } from "@/lib/admin-guard";
import { ANALYTICS_ACTION_MIN_ROLE } from "@/lib/analytics-action-roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  campaignLabel,
  offerStatus,
  demand,
  goals,
  money,
  nextTest,
  type Sales,
  type Goals,
} from "@/lib/revenue-performance";
import { percent, rate } from "@/lib/rate";
import type { Entry } from "@/lib/executive-growth";

const path = "/admin/analytics/executive";
async function setGoals(slug: string, form: FormData) {
  "use server";
  const guard = await authorizeAdmin({
    communityId: slug,
    minRole: ANALYTICS_ACTION_MIN_ROLE.setWeeklyGoals,
  });
  if (!guard.ok) notFound();
  const input = goals(["joins", "repeats", "sales"].map((k) => form.get(k)));
  const result = (status: string) =>
    path +
    "?target=" +
    encodeURIComponent(slug) +
    "&status=" +
    status +
    "#sales-" +
    encodeURIComponent(slug);
  if (!input) redirect(result("invalid"));
  const { error } = await createAdminClient()
    .from("artist_weekly_goals")
    .upsert(
      {
        community_id: slug,
        ...input,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "community_id" },
    );
  if (error) redirect(result("error"));
  revalidatePath(path);
  redirect(result("saved"));
}

export default function Performance({
  row,
  data,
  status,
  canSetGoals,
}: {
  row: Entry;
  data: { sales: Sales; goals: Goals | null } | null;
  status?: string;
  canSetGoals: boolean;
}) {
  if (!data)
    return <p>{row.name} · Sales report unavailable. Figures withheld.</p>;
  const { sales: s, goals: g } = data;
  const markets = demand(s.markets);
  const metrics = [
    { label: "New memberships", actual: row.s.joined, target: g?.joins },
    { label: "Repeat participants", actual: row.s.repeat, target: g?.repeats },
    {
      label: "Fulfilled sales",
      actual: s.sales,
      target: g?.sales_cents,
      cash: true,
    },
  ];
  return (
    <section
      id={"sales-" + row.slug}
      className="space-y-5 rounded-3xl border border-emerald-300/25 bg-gradient-to-br from-emerald-950/60 to-slate-950 p-5 text-sm"
    >
      <h2 className="text-xl font-semibold">
        {row.name} · Weekly growth and sales
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-xl bg-black/30 p-4">
            <p>{m.label}</p>
            <strong className="text-2xl">
              {m.cash ? money(m.actual) : m.actual}
            </strong>
            {m.target ? (
              <>
                <p>
                  Target {m.cash ? money(m.target) : m.target} · {percent(m.actual, m.target)}
                </p>
                <progress
                  className="w-full accent-emerald-300"
                  aria-label={m.label}
                  max={m.target}
                  value={Math.min(m.target, m.actual)}
                />
              </>
            ) : (
              <p>No target set</p>
            )}
          </div>
        ))}
      </div>
      <p
        className={
          s.offers
            ? "text-white/80"
            : "rounded-xl bg-amber-200/10 p-3 text-amber-100"
        }
      >
        {offerStatus(s)}{" "}
        <Link className="underline" href="/admin/offers">
          Review offers
        </Link>
      </p>
      <p>
        Prior week {money(s.previous)} · Change {money(s.sales - s.previous)} · {s.buyers} buyers
        · Tickets {money(s.tickets)} · Merchandise {money(s.merch)}
      </p>
      <p className="text-xs text-white/75">
        Positive cash amounts on fulfilled in-app purchases by current eligible
        members. Excludes points-only orders, external stores and outside box
        offices. Other offer types are included in the total.
      </p>
      {status && (
        <p role="status">
          {status === "saved"
            ? "Targets saved."
            : status === "invalid"
              ? "Enter positive whole numbers."
              : "Couldn’t save targets."}
        </p>
      )}
      {canSetGoals && (
        <details>
          <summary className="cursor-pointer font-semibold text-emerald-200">
            Set ongoing weekly targets
          </summary>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-3"
            action={setGoals.bind(null, row.slug)}
          >
            {metrics.map((m, i) => (
              <label key={m.label}>
                {m.label}
                {m.cash ? " (USD)" : ""}
                <input
                  className="mt-1 w-full rounded-lg bg-black/50 p-3"
                  type="number"
                  min="1"
                  max={m.cash ? 100000000 : 1000000}
                  step="1"
                  required
                  name={["joins", "repeats", "sales"][i]}
                  defaultValue={m.cash && m.target ? m.target / 100 : m.target}
                />
              </label>
            ))}
            <button className="rounded-full bg-emerald-200 px-4 py-2 font-bold text-black">
              Save targets
            </button>
          </form>
          <p className="mt-2 text-xs">
            Current goals apply to the displayed week and future weeks until
            changed.
          </p>
        </details>
      )}
      <h3 className="text-lg font-semibold">Campaign comparison · 90 days</h3>
      {!s.campaigns.length ? (
        <p>No tracked placements yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left">
            <thead>
              <tr>
                {[
                  "Campaign / source / type",
                  "Visits",
                  "Joins",
                  "Join rate",
                  "Buyers",
                  "Sales",
                  "Sales per visit",
                ].map((h) => (
                  <th key={h} className="p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.campaigns.map((c) => (
                <tr key={campaignLabel(c)} className="border-t border-white/15">
                  <th className="p-2">
                    {campaignLabel(c)}
                    {c.provisional ? " · provisional" : ""}
                  </th>
                  {[
                    c.visits,
                    c.joins,
                    rate(c.joins, c.visits, "visits"),
                    c.buyers,
                    money(c.cents),
                    money(c.cents / c.visits),
                  ].map((v, i) => (
                    <td key={i} className="p-2">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-white/75">
        Visits in the 90 days up to the end of the completed week count a
        browser once per link every seven days and exclude pilot_qa_ tests. The
        last tracked invitation within seven days receives credit for a new
        membership that is still current. Sales are fulfilled in-app cash
        purchases placed after joining and fulfilled within 30 days of joining.
        Figures can overlap weekly sales and do not establish incremental lift.
        Provisional placements have visits less than 37 days old.
      </p>
      <aside className="rounded-xl bg-white/10 p-4">
        <strong>Next test</strong>
        <p className="my-2">{nextTest(s)}</p>
        <Link
          className="text-emerald-200 underline"
          href={
            "/admin/analytics/" +
            encodeURIComponent(row.slug) +
            "/intelligence#growth"
          }
        >
          Create tracked links and QR codes
        </Link>
      </aside>
      <h3 className="text-lg font-semibold">Tour demand · 90 days</h3>
      <p className="text-xs text-white/75">
        Exploratory score for comparing markets, not a ticket forecast. One
        point per member, two additional points per participant and five per
        ticket buyer. Markets require five members. Groups of one to four buyers
        are hidden and contribute no buyer points.
      </p>
      {!markets.length ? (
        <p>
          No qualifying markets. Invite fans to add their city and region before
          testing local demand.
        </p>
      ) : (
        markets.slice(0, 10).map((m) => (
          <div className="border-t border-white/10 pt-2" key={m.market}>
            <strong>
              {m.market} · {m.score} points
            </strong>
            <p>
              {m.members} members · {m.active} participants · {m.buyers ?? "<5"} ticket buyers
            </p>
          </div>
        ))
      )}
    </section>
  );
}
