import Link from "next/link";
import { usd } from "@/lib/store";
import type { Fan, Segment } from "@/lib/fan-value";
import { PAGE_SIZE, paginate } from "@/lib/fan-value/audience";

function FanTable({ rows, segment }: { rows: Fan[]; segment: Segment }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm">
        <thead>
          <tr>
            {[
              "Member",
              "Signal",
              "30-day activity",
              "Recorded sales",
              "Email opt-in",
            ].map((k) => (
              <th className="p-3" key={k}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => (
            <tr key={f.id} className="border-t border-white/10">
              <th className="p-3">
                {f.name} · {f.id.slice(0, 8)}
              </th>
              <td>{f.labels.get(segment)}</td>
              <td>{f.recent} days</td>
              <td>{usd(f.value)}</td>
              <td>{f.consent ? "Recorded" : "Unconfirmed"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Pager({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  return (
    <div className="flex gap-4">
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      Page {page} of {pages}
      {page < pages && <Link href={href(page + 1)}>Next</Link>}
    </div>
  );
}

/** One page of the fans in a segment, or a note when there are none. */
export default function FanList({
  matches,
  segment,
  requestedPage,
  href,
}: {
  matches: Fan[];
  segment: Segment;
  requestedPage: string | undefined;
  href: (page: number) => string;
}) {
  const { page, pages } = paginate(matches.length, requestedPage);
  if (!matches.length) return <p>No matching fans yet.</p>;
  return (
    <>
      <FanTable
        rows={matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        segment={segment}
      />
      <Pager page={page} pages={pages} href={href} />
    </>
  );
}
