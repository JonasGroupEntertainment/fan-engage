import { usd } from "@/lib/store";
import type { Intelligence } from "@/lib/fan-value";
import { panel, subtitle } from "./styles";

type Group = Intelligence["groups"][number];

function GroupCard({ g, members }: { g: Group; members: number }) {
  return (
    <article className="space-y-2 rounded-2xl bg-white/5 p-4">
      <p className="font-bold">
        {g.name} · {g.current} now
      </p>
      <progress
        className="w-full accent-cyan-300"
        max={members || 1}
        value={g.current}
      />
      <p className={subtitle}>
        {g.sample} comparable members · {g.buyers} buyers
      </p>
      <p className="text-amber-200">
        {g.benchmark === null
          ? "Insufficient purchase history"
          : usd(g.benchmark) +
            " per member · " +
            usd(Math.round((g.cents * g.current) / g.sample)) +
            " scenario"}
      </p>
    </article>
  );
}

export default function Forecast({
  groups,
  members,
}: {
  groups: Group[];
  members: number;
}) {
  return (
    <section id="forecast" className={panel}>
      <h2 className="text-xl font-bold">90-day revenue outlook</h2>
      <p className={subtitle}>
        Members are grouped by active days in the previous 90 days. Quiet means
        0, Participant 1–2, Regular 3–6 and Superfan 7 or more. The scenario
        applies each group’s historical spend per member to today’s group size.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map((g) => (
          <GroupCard key={g.name} g={g} members={members} />
        ))}
      </div>
      <p className={subtitle}>
        Historical groups use the 90 days before the last 90, then measure paid
        revenue during the last 90. Each needs 30 members and 5 buyers. Current
        members only, so departures and changes in inventory can skew estimates.
        No guaranteed return.
      </p>
    </section>
  );
}
