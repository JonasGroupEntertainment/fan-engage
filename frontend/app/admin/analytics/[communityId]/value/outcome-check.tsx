import type { Intelligence, Segment } from "@/lib/fan-value";

type Replay = Intelligence["evidence"]["rising"];

/** The evidence for a segment's rule, where one is replayed. */
export function replayFor(
  evidence: Intelligence["evidence"],
  segment: Segment,
) {
  return segment === "Rising Superfans"
    ? evidence.rising
    : segment === "Cooling off"
      ? evidence.cooling
      : null;
}

export default function OutcomeCheck({
  replay,
  segment,
}: {
  replay: Replay;
  segment: Segment;
}) {
  return (
    <aside className="rounded-xl bg-cyan-950/50 p-4 text-sm">
      <strong>30-day outcome check · </strong>
      {replay.sample < 30
        ? "Fewer than 30 current members matched this rule a month ago. Rate withheld."
        : replay.hits +
          " of " +
          replay.sample +
          " similar current members (" +
          Math.round((100 * replay.hits) / replay.sample) +
          "%) " +
          (segment === "Rising Superfans"
            ? "are Superfans today."
            : "remained inactive without a retained purchase.")}{" "}
      This historical comparison uses current refund records.
    </aside>
  );
}
