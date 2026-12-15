import Link from "next/link";
import type { Segment } from "@/lib/fan-value";

export default function SegmentTabs({
  counts,
  segment,
  href,
}: {
  counts: { key: Segment; count: number }[];
  segment: Segment;
  href: (segment: Segment) => string;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {counts.map(({ key, count }) => (
        <Link
          key={key}
          href={href(key)}
          aria-current={segment === key ? "true" : undefined}
          className={
            "rounded-xl border p-3 text-sm " +
            (segment === key
              ? "border-amber-200 bg-amber-100 text-black"
              : "border-white/20")
          }
        >
          <span className="block text-2xl font-bold">{count}</span>
          {key}
        </Link>
      ))}
    </div>
  );
}
