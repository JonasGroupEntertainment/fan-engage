import Link from "next/link";
import type { Intelligence, Segment } from "@/lib/fan-value";
import Audience from "./audience";
import Forecast from "./forecast";
import Header from "./header";
import Markets from "./markets";
import Sources from "./sources";

export default function Report({
  artistName,
  root,
  data,
  segment,
  consent,
  requestedPage,
}: {
  artistName: string;
  root: string;
  data: Intelligence;
  segment: Segment;
  consent: boolean;
  requestedPage: string | undefined;
}) {
  const { fans, total, buyers, located } = data;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 text-white">
      <Link className="text-cyan-200 underline" href={root + "/intelligence"}>
        ← Artist intelligence
      </Link>
      <Header
        artistName={artistName}
        fans={fans}
        total={total}
        buyers={buyers}
        located={located}
      />
      <Audience
        data={data}
        root={root}
        segment={segment}
        consent={consent}
        requestedPage={requestedPage}
      />
      <Forecast groups={data.groups} members={fans.length} />
      <Markets
        emerging={data.emerging}
        located={located}
        members={fans.length}
        root={root}
      />
      <Sources sources={data.sources} unattributed={data.unattributed} />
    </main>
  );
}
