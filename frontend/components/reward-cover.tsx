"use client";

import Image from "next/image";
import { useState } from "react";
import { Star, Music2, Ticket, Headphones, Disc3 } from "lucide-react";

function design(title: string) {
  if (/spotlight/i.test(title)) return { Icon: Star, colors: "#361369, #ac397d, #ff9766" };
  if (/wallpaper/i.test(title)) return { Icon: Music2, colors: "#132f69, #5753ba, #ac67d9" };
  if (/access|pass/i.test(title)) return { Icon: Ticket, colors: "#481761, #8848bc, #ed6597" };
  if (/audio|voice/i.test(title)) return { Icon: Headphones, colors: "#122855, #16648c, #26afa9" };
  return { Icon: Disc3, colors: "#28104f, #5145ae, #d450a6" };
}

export default function RewardCover({ title, url, compact = false }: {
  title: string; url: string | null; compact?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const { Icon, colors } = design(title);
  return (
    <div aria-hidden="true" className={`relative isolate grid shrink-0 place-items-center overflow-hidden rounded-xl ${compact ? "h-14 w-14" : "h-36 w-full"}`}
      style={{ background: `linear-gradient(120deg, ${colors})` }}>
      <div className="absolute inset-0 opacity-40" style={{ background: "repeating-radial-gradient(circle at 50% 50%, transparent 0 8px, #ffffff40 9px, transparent 10px 14px)" }} />
      <span className={`relative grid place-items-center rounded-full border border-white/50 bg-black/20 text-white shadow-lg ${compact ? "h-10 w-10" : "h-24 w-24 ring-4 ring-white/15"}`}>
        <Icon size={compact ? 22 : 46} strokeWidth={1.5} />
      </span>
      {url && failed !== url && (
        <Image src={url} alt="" fill sizes={compact ? "56px" : "(max-width: 640px) 100vw, 400px"}
          className="object-cover" onError={() => setFailed(url)} />
      )}
    </div>
  );
}
