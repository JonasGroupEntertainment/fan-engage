"use client";
import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { concertLink, placements } from "@/lib/artist-invites";

export default function Concert({
  base,
  slug,
  artist,
  campaign,
}: {
  base: string;
  slug: string;
  artist: string;
  campaign?:string;
}) {
  const [show, setShow] = useState(campaign??"");
  const [place, setPlace] = useState<(typeof placements)[number]>("merch");
  const [message, set] = useState("");
  const art = useRef<SVGSVGElement>(null);
  const url = concertLink(base, slug, show, place);
  function save() {
    if (!art.current) return;
    const blob = new Blob(
      [new XMLSerializer().serializeToString(art.current)],
      { type: "image/svg+xml" },
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = slug + "-" + show + "-" + place + ".svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  }
  return (
    <section className="space-y-4 rounded-3xl border border-amber-100/20 bg-slate-950 p-6">
      <h2 className="text-xl font-bold">Concert QR studio</h2>
      <p>
        Use one public code per show, then export a poster for each placement.
        Test the printed QR before doors open.
      </p>
      <label>
        Show code
        <input
          readOnly={!!campaign} maxLength={38}
          value={show}
          onChange={(e) => {
            setShow(e.target.value.toLowerCase());
            set("");
          }}
          placeholder="nashville-2027-03-05"
          className="my-2 block w-full rounded-xl border border-white/20 bg-white/5 p-3"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {placements.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={place === k}
            className="rounded-full border border-white/30 px-4 py-2 capitalize aria-pressed:bg-amber-200 aria-pressed:text-black"
            onClick={() => {
              setPlace(k);
              set("");
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {url ? (
        <div className="flex flex-wrap items-center gap-5">
          <svg
            ref={art}
            xmlns="http://www.w3.org/2000/svg"
            width="800"
            height="1000"
            viewBox="0 0 800 1000"
            className="h-auto w-64 max-w-full"
            role="img"
            aria-label={artist + " concert signup QR poster"}
          >
            <rect width="800" height="1000" fill="#100f28" />
            {[350, 370, 390, 410, 430].map((r) => (
              <circle
                key={r}
                cx="400"
                cy="478"
                r={r}
                stroke="#5e3875"
                strokeWidth="3"
                fill="none"
              />
            ))}
            <g
              fill="#ffe09c"
              fontFamily="sans-serif"
              textAnchor="middle"
              fontWeight="bold"
            >
              <text x="400" y="80" fontSize="24" letterSpacing="6">
                FAN ENGAGE PRO
              </text>
              <text
                x="400"
                y="181"
                fontSize={Math.min(76, 650 / Math.max(1, artist.length))}
                fill="white"
              >
                {artist}
              </text>
              <text x="400" y="860" fontSize="51">
                Scan to join the fan club
              </text>
              <text x="400" y="928" fontSize="22" fill="white">
                {show} / {place}
              </text>
            </g>
            <g transform="translate(130,245)">
              <QRCodeSVG value={url} size={540} level="Q" marginSize={5} />
            </g>
          </svg>
          <div className="min-w-0 flex-1 basis-52 space-y-3">
            <p className="break-all text-cyan-200">{url}</p>
            <button
              className="rounded-full bg-amber-200 px-4 py-3 font-bold text-black"
              onClick={save}
            >
              Download print SVG
            </button>
            <button
              className="ml-3 underline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  set("Copied");
                } catch {
                  set("Select and copy the URL above");
                }
              }}
            >
              Copy QR link
            </button>
            <p role="status">{message}</p>
          </div>
        </div>
      ) : (
        <p>
          Start with a letter or number. Use letters, digits, underscores and
          hyphens only.
        </p>
      )}
    </section>
  );
}
