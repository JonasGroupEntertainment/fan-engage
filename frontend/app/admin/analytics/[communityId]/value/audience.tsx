import Link from "next/link";
import type { Intelligence, Segment } from "@/lib/fan-value";
import {
  segmentCounts,
  segmentHref,
  segmentMatches,
} from "@/lib/fan-value/audience";
import FanList from "./fan-list";
import OutcomeCheck, { replayFor } from "./outcome-check";
import SegmentTabs from "./segment-tabs";
import { next } from "./segment-copy";
import { panel, subtitle } from "./styles";

export default function Audience({
  data,
  root,
  segment,
  consent,
  requestedPage,
}: {
  data: Pick<Intelligence, "fans" | "evidence">;
  root: string;
  segment: Segment;
  consent: boolean;
  requestedPage: string | undefined;
}) {
  const href = (s: Segment, only = consent, page = 1) =>
    segmentHref(root, s, only, page);
  const matches = segmentMatches(data.fans, segment, consent);
  const replay = replayFor(data.evidence, segment);
  return (
    <section id="audience" className={panel}>
      <h2 className="text-xl font-bold">Fan opportunities</h2>
      <p className={subtitle}>
        Select a group to see why fans qualify. Groups overlap. Engagement
        counts distinct UTC days with eligible check-ins, votes, challenges,
        RSVPs, drops, referrals or shares.
      </p>
      <Link
        className="inline-block text-sm text-cyan-200 underline"
        href={href(segment, !consent)}
      >
        {consent
          ? "Show all eligible members"
          : "Filter to recorded email opt-ins"}
      </Link>
      <SegmentTabs
        counts={segmentCounts(data.fans, consent)}
        segment={segment}
        href={(key) => href(key)}
      />
      <p>{next[segment]}</p>
      {replay && <OutcomeCheck replay={replay} segment={segment} />}
      <p className={subtitle}>
        {consent ? "Recorded email opt-ins only. " : ""}Review current marketing
        permissions and suppressions before outreach. Nothing is sent here.
      </p>
      <FanList
        matches={matches}
        segment={segment}
        requestedPage={requestedPage}
        href={(to) => href(segment, consent, to)}
      />
    </section>
  );
}
