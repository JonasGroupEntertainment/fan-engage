import Link from "next/link";
import { notFound } from "next/navigation";
import { authorizeAdmin } from "@/lib/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUnpublishedArtistSlug } from "@/lib/artists";
import { APP_URL } from "@/lib/app-url";
import { getFoundingFanClaimState } from "@/lib/data/founding-fans";
import { readPlan, results } from "@/lib/launch-data";
import { stages, tasks, windows } from "@/lib/launch";
import Concert from "../intelligence/concert";
import Performance from "./performance";
import { Clock, Studio } from "./studio";
import Live from "./live";
import { savePlan } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artist Launch Command Center" };
const panel =
  "space-y-4 rounded-3xl border border-white/15 bg-slate-950/75 p-6";
const input =
  "mt-2 block w-full min-w-0 rounded-xl border border-white/20 bg-slate-950 p-3";
const notices: Record<string, string> = {
  saved: "Private plan saved. No messages or posts were sent.",
  invalid:
    "Check your date, campaign code and objectives. Targets must be positive and cumulative. Joins cannot exceed visits.",
  conflict:
    "This plan has changed elsewhere. Review the latest version before saving.",
  error: "Save failed. Review the plan before retrying.",
};
export default async function Launch({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ state?: string }>;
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
    .select("name,hero_image")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (!artist) notFound();
  const plan = await readPlan(slug).catch(() => null);
  if (!plan)
    return (
      <main className={panel}>
        Launch plan unavailable. Editing is paused until the saved version can
        be read.
      </main>
    );
  const root = "/admin/analytics/" + encodeURIComponent(slug),
    state = (await searchParams).state;
  const now = +new Date();
  const started = plan.launch_at && Date.parse(plan.launch_at) <= now;
  const [founders, rows] = await Promise.all([
    getFoundingFanClaimState(slug),
    started ? results(slug).catch(() => null) : null,
  ]);
  const completed = plan.tasks.length,
    total = Object.keys(tasks).length;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 text-white">
      <Link className="text-cyan-200 underline" href={root + "/intelligence"}>
        ← Artist intelligence
      </Link>
      <header className="space-y-5 rounded-3xl border border-amber-100/20 bg-gradient-to-br from-[#55223c] via-[#241736] to-[#0b2330] p-7">
        <p className="text-xs font-bold uppercase tracking-[.22em] text-amber-200">
          {artist.name} · {stages[plan.stage]}
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">
          Artist Launch Command Center
        </h1>
        <p>
          {plan.launch_at
            ? new Date(plan.launch_at).toUTCString()
            : "Launch date open"}{" "}
          · {completed} of {total} checks confirmed
        </p>
        <progress
          aria-label="Confirmed readiness checks"
          value={completed}
          max={total}
          className="w-full accent-amber-200"
        />
        <nav className="flex flex-wrap gap-4 text-sm text-cyan-100 underline">
          <a href="#plan">Plan</a>
          <a href="#assets">Social kit</a>
          <a href="#poster">Concert QR</a>
          <a href="#results">Performance</a>
          <Link href={root + "/intelligence#advisor"}>Growth Advisor</Link>
        </nav>
      </header>
      {state && Object.hasOwn(notices, state) && (
        <p role="status">{notices[state]}</p>
      )}
      <section className={panel} id="results">
        <h2 className="text-xl font-bold">
          Launch performance · {plan.campaign}
        </h2>
        <p className="text-sm">
          Each window runs from the launch time to its cutoff: 24 hours, 30,
          60 or 90 days. It counts visits on this campaign code and its
          concert poster codes inside the window. Tracked visits include
          repeats. Joins require an active, nonstaff, nonsuspended membership
          linked within seven days and before each cutoff. Sales are store
          orders placed after enrollment and paid before the cutoff, reduced
          by current refunds. Membership changes can revise results.
        </p>
        <Performance plan={plan} rows={rows} now={now} />
        {plan.launch_at && <Live />}
        <p className="text-xs text-white/70">
          Checked {new Date(now).toUTCString()}
        </p>
      </section>
      {plan.launch_at && <Clock date={plan.launch_at} slug={slug} />}
      <form
        id="plan"
        key={plan.revision}
        action={savePlan.bind(null, slug)}
        className={panel}
      >
        <input type="hidden" name="revision" value={plan.revision} />
        <h2 className="text-xl font-bold">Private launch plan</h2>
        <p>
          Set one campaign per artist. Changing the code or date recalculates
          this report. Saving sets the advisor stage immediately. Scheduling
          does not publish, send messages, open checkout or automatically change
          stages.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Lifecycle stage
            <select className={input} defaultValue={plan.stage} name="stage">
              {Object.entries(stages).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Launch time · UTC
            <input
              className={input}
              name="launch"
              type="datetime-local"
              defaultValue={plan.launch_at?.slice(0, 16) ?? ""}
            />
          </label>
          <label>
            Public tracking code
            <input
              required
              className={input}
              name="campaign"
              maxLength={38}
              defaultValue={plan.campaign}
            />
            <span className="text-xs">
              Lowercase letters, numbers, hyphens and underscores. No personal
              details.
            </span>
          </label>
          <label>
            Social caption
            <textarea
              name="caption"
              rows={3}
              maxLength={500}
              className={input}
              defaultValue={plan.caption}
              placeholder="Optional. The studio adds a tracked link."
            />
          </label>
        </div>
        <h3 className="font-semibold">Onboarding and readiness</h3>
        <p className="text-sm">
          Hero image {artist.hero_image ? "on file" : "missing"} ·{" "}
          {founders.claimed} of {founders.cap} public Founding Fan spots
          recorded ·{" "}
          <Link
            className="underline"
            href={"/artists/" + encodeURIComponent(slug)}
          >
            Check fan experience
          </Link>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(tasks).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-3 rounded-xl bg-white/5 p-3"
            >
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-amber-200"
                name="task"
                value={key}
                defaultChecked={plan.tasks.includes(key)}
              />
              {label}
            </label>
          ))}
        </div>
        <h3 className="font-semibold">Cumulative objectives · Optional</h3>
        {windows.map((n) => (
          <fieldset key={n}>
            <legend>{n === 1 ? "First 24 hours" : n + " days"}</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["visits", "joins", "sales"] as const).map((k) => {
                const key = k + n;
                return (
                  <label className="text-sm" key={key}>
                    {k === "sales"
                      ? "Sales USD"
                      : k === "visits"
                        ? "Visits"
                        : "Joins"}
                    <input
                      className={input}
                      name={key}
                      type="number"
                      step={k === "sales" ? 0.01 : 1}
                      min={k === "sales" ? 0.01 : 1}
                      defaultValue={
                        plan.targets[key]
                          ? plan.targets[key] / (k === "sales" ? 100 : 1)
                          : ""
                      }
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        <button className="rounded-full bg-amber-100 px-6 py-3 font-bold text-black">
          Save private plan
        </button>
      </form>
      <div id="assets">
        <Studio
          key={plan.revision}
          base={APP_URL}
          artist={artist.name}
          slug={slug}
          campaign={plan.campaign}
          caption={plan.caption}
        />
      </div>
      <div id="poster">
        <Concert
          key={plan.revision}
          base={APP_URL}
          slug={slug}
          artist={artist.name}
          campaign={plan.campaign}
        />
      </div>
    </main>
  );
}
