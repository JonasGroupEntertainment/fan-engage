import { usd } from "@/lib/store";
import type { Intelligence } from "@/lib/fan-value";
import { panel, subtitle } from "./styles";

type Source = Intelligence["sources"][number];

function SourceTable({ sources }: { sources: Source[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm">
        <thead>
          <tr>
            {[
              "Source / campaign / medium",
              "Visits",
              "Joins",
              "Repeat",
              "Buyers",
              "Sales",
              "Per visit",
              "Next test",
            ].map((k) => (
              <th className="p-2" key={k}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sources.map((c) => (
            <tr className="border-t border-white/10" key={c.name}>
              <th className="p-2">{c.name}</th>
              <td>{c.visits}</td>
              <td>{c.joins}</td>
              <td>{c.repeat}</td>
              <td>{c.buyers}</td>
              <td>{usd(c.cents)}</td>
              <td>{usd(Math.round(c.perVisit))}</td>
              <td>{c.action}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Sources({
  sources,
  unattributed,
}: {
  sources: Source[];
  unattributed: number;
}) {
  const ready = sources.find((c) => c.test);
  return (
    <section id="sources" className={panel}>
      <h2 className="text-xl font-bold">Campaign decisions</h2>
      <p className="text-amber-200">
        {ready
          ? "First candidate for a controlled budget test · " + ready.name
          : "Hold budget increases until a campaign has enough buyer evidence."}
      </p>
      <p className={subtitle}>
        All tracked visits to date, leaving out pilot_qa_ test campaigns. A join
        is a current member who enrolled within seven days of their tracked
        visit. Sales are every store payment less refunds, plus fulfilled in-app
        cash purchases, on orders placed at any time after enrollment, with no
        end date. Repeat engagement means at least two active days in the last
        30. A budget test requires 100 visits, 20 joins and 5 buyers. Candidates
        rank by sales per visit. Review campaign cost and margin before
        increasing spend.
      </p>
      {sources.length ? (
        <SourceTable sources={sources} />
      ) : (
        <p>No tracked campaigns yet.</p>
      )}
      <p>Sales without a qualifying campaign · {usd(unattributed)}</p>
    </section>
  );
}
