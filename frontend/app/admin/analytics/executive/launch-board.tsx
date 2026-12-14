import Link from "next/link";
import { readPlan, results } from "@/lib/launch-data";
import { stages, tasks } from "@/lib/launch";
import Performance from "../[communityId]/launch/performance";
export default async function LaunchBoard({
  artists,
}: {
  artists: { name: string; slug: string }[];
}) {
  const now = +new Date();
  const cards = await Promise.all(
    artists.map(async (a) => {
      const plan = await readPlan(a.slug).catch(() => null);
      const rows =
        plan?.launch_at && Date.parse(plan.launch_at) <= now
          ? await results(a.slug).catch(() => null)
          : null;
      return (
        <article
          key={a.slug}
          className="space-y-2 border-t border-white/15 py-4"
        >
          <Link
            href={"/admin/analytics/" + encodeURIComponent(a.slug) + "/launch"}
            className="font-bold text-cyan-200 underline"
          >
            {a.name} →
          </Link>
          {plan ? (
            <>
              <p>
                {stages[plan.stage]} · {plan.tasks.length}/
                {Object.keys(tasks).length} readiness checks ·{" "}
                {plan.launch_at
                  ? new Date(plan.launch_at).toUTCString()
                  : "No launch date set"}
              </p>
              {plan.launch_at && (
                <Performance plan={plan} rows={rows} now={now} />
              )}
            </>
          ) : (
            <p>Plan unavailable.</p>
          )}
        </article>
      );
    }),
  );
  return (
    <section className="space-y-3 rounded-3xl border border-amber-100/20 p-5">
      <h2 className="text-xl font-bold">Artist launches</h2>
      <p className="text-sm">
        Cumulative campaign results against saved goals. Sales are store
        payments less refunds for tracked new members.
      </p>
      {cards}
    </section>
  );
}
