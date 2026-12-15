import Link from "next/link";
import type { Intelligence } from "@/lib/fan-value";
import { panel, subtitle } from "./styles";

type Market = Intelligence["emerging"][number];

function MarketRow({ m }: { m: Market }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
      <strong>{m.name}</strong>
      <span>
        {m.previous} → {m.current} active · +{m.current - m.previous}
      </span>
      <span>
        {m.joins} new members ·{" "}
        {m.intent > 0 && m.intent < 5 ? "<5" : m.intent} merchandise or VIP
        signals
      </span>
    </div>
  );
}

export default function Markets({
  emerging,
  located,
  members,
  root,
}: {
  emerging: Market[];
  located: number;
  members: number;
  root: string;
}) {
  return (
    <section id="markets" className={panel}>
      <h2 className="text-xl font-bold">Emerging markets</h2>
      <p className={subtitle}>
        {located} of {members} members have a city and region. Ranked by growth
        in distinct active fans over consecutive 30-day windows. At least five
        active fans required.
      </p>
      {!emerging.length ? (
        <p>No markets meet the growth and activity thresholds yet.</p>
      ) : (
        emerging.slice(0, 12).map((m) => <MarketRow key={m.name} m={m} />)
      )}
      <Link
        className="block text-cyan-200 underline"
        href={root + "/intelligence#growth"}
      >
        Review tour markets and campaign links
      </Link>
    </section>
  );
}
