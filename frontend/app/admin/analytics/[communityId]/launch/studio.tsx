"use client";
import { useState, useRef, useEffect } from "react";
import { calendar, countdown, schedule } from "@/lib/launch";
import QR from "@/components/invite-qr";

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function Clock({ date, slug }: { date: string; slug: string }) {
  const [time, setTime] = useState<string>("Scheduled");
  useEffect(() => {
    const tick = () => setTime(countdown(date, Date.now()));
    const first = setTimeout(tick, 0),
      timer = setInterval(tick, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [date]);
  return (
    <section className="space-y-4 rounded-3xl border border-amber-200/30 bg-amber-100/5 p-6">
      <p className="text-xs uppercase tracking-widest text-amber-100">
        Campaign schedule · UTC
      </p>
      <h2 className="text-3xl font-semibold">{time}</h2>
      {schedule(date).map((s) => (
        <div
          key={s.offset}
          className="flex flex-wrap justify-between gap-2 border-t border-white/10 pt-2"
        >
          <span>{s.title}</span>
          <time dateTime={s.date}>{s.date.slice(0, 16).replace("T", " ")}</time>
        </div>
      ))}
      <button
        className="rounded-full bg-amber-100 px-4 py-2 font-bold text-black"
        onClick={() =>
          download(
            new Blob([calendar(slug, date, new Date().toISOString())], {
              type: "text/calendar",
            }),
            slug + "-schedule.ics",
          )
        }
      >
        Download team calendar
      </button>
      <p className="text-sm">
        Calendar reminders are for your team. Publishing is manual.
      </p>
    </section>
  );
}

export function Studio({
  base,
  slug,
  artist,
  campaign,
  caption,
}: {
  base: string;
  slug: string;
  artist: string;
  campaign: string;
  caption: string;
}) {
  const [platform, setPlatform] = useState("instagram"),
    [story, setStory] = useState(false),
    [feedback, set] = useState("");
  const svg = useRef<SVGSVGElement>(null);
  const link =
    base.replace(/\/$/, "") +
    "/go/" +
    encodeURIComponent(slug) +
    "?source=" +
    platform +
    "&campaign=" +
    campaign;
  const copy =
    (caption ||
      "Come join my fan community! Cast your first vote and see what’s waiting for you.") +
    " " +
    link;
  const h = story ? 1920 : 1080,
    y = h / 2;
  async function exportPost() {
    if (!svg.current) return;
    const data = new Blob(
      [new XMLSerializer().serializeToString(svg.current)],
      { type: "image/svg+xml" },
    );
    const url = URL.createObjectURL(data);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      ctx.drawImage(img, 0, 0, 1080, h);
      canvas.toBlob((blob) => {
        if (blob)
          download(blob, campaign + (story ? "-story" : "-square") + ".png");
        else set("Unable to export PNG.");
      });
    } catch {
      set("Image export failed. Try another browser.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <section className="space-y-4 rounded-3xl border border-white/15 bg-slate-950 p-6">
      <h2 className="text-xl font-bold">Social launch kit</h2>
      <div className="grid items-center gap-6 md:grid-cols-2">
        <svg
          ref={svg}
          role="img"
          aria-label={artist + " fan community launch graphic"}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={"0 0 1080 " + h}
          width="1080"
          height={h}
          className="mx-auto h-auto max-h-[500px] w-full"
        >
          <defs>
            <linearGradient id="dusk" x2="1" y2="1">
              <stop stopColor="#441647" />
              <stop offset=".53" stopColor="#191635" />
              <stop offset="1" stopColor="#074c56" />
            </linearGradient>
          </defs>
          <rect width="1080" height={h} fill="url(#dusk)" />
          <circle cx="950" cy={y - 460} r="452" fill="#100d24" />
          {Array.from({ length: 26 }, (_, i) => (
            <circle
              key={i}
              cx="950"
              cy={y - 460}
              r={142 + i * 12}
              fill="none"
              stroke="#9976ca"
              strokeOpacity=".32"
              strokeWidth="3"
            />
          ))}
          <circle cx="950" cy={y - 460} r="126" fill="#ffaf78" />
          <circle cx="950" cy={y - 460} r="22" fill="#110d23" />
          <g fill="#fff4e6" fontFamily="Arial, sans-serif">
            <text
              x="78"
              y={y - 315}
              fontSize="32"
              letterSpacing="7"
              fill="#ffc49d"
            >
              FAN ENGAGE PRO
            </text>
            <text
              x="72"
              y={y - 72}
              fontWeight="900"
              fontSize={Math.min(174, 910 / Math.max(1, artist.length * 0.79))}
            >
              {artist}
            </text>
            <path d={"M80 " + y + " h900"} stroke="#ffb684" strokeWidth="4" />
            <text x="78" y={y + 133} fontSize="78" fontWeight="700">
              Join the fan club.
            </text>
            <text x="80" y={y + 222} fontSize="43">
              Cast a vote. Collect rewards.
            </text>
            <text x="80" y={y + 380} fontSize="34" fill="#93ece3">
              FANENGAGEPRO.COM
            </text>
          </g>
        </svg>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            {["Square", "Story"].map((k, i) => (
              <button
                className="rounded-full border border-white/30 px-4 py-2 aria-pressed:bg-white aria-pressed:text-black"
                key={k}
                aria-pressed={story === !!i}
                onClick={() => setStory(!!i)}
              >
                {k}
              </button>
            ))}
          </div>
          <button
            onClick={exportPost}
            className="rounded-full bg-amber-100 px-4 py-2 font-bold text-black"
          >
            Download {story ? "1080 × 1920" : "1080 × 1080"} PNG
          </button>
          <label className="block">
            Channel
            <select
              className="ml-2 rounded-lg bg-slate-800 p-2"
              value={platform}
              onChange={(e) => {
                setPlatform(e.target.value);
                set("");
              }}
            >
              {["instagram", "tiktok", "youtube", "other"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <p className="whitespace-pre-wrap break-words rounded-2xl bg-white/5 p-4">
            {copy}
          </p>
          <button
            className="text-cyan-200 underline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(copy);
                set("Copied");
              } catch {
                set("Select the caption and link above to copy.");
              }
            }}
          >
            Copy caption and tracked link
          </button>
          <p role="status">{feedback}</p>
          <details>
            <summary className="cursor-pointer">Show channel QR</summary>
            <QR url={link + "&via=qr"} />
          </details>
          <p className="text-sm text-white/70">
            Use the tracked link with the image. Artwork alone does not identify
            the channel.
          </p>
        </div>
      </div>
    </section>
  );
}
