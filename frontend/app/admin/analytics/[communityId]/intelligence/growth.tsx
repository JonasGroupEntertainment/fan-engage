"use client";
import { useState } from "react";
import QR from "@/components/invite-qr";
import { channels, validSource, type sources } from "@/lib/fan-growth";
import { percent, rate } from "@/lib/rate";

type Market = {
  name: string;
  members: number;
  active: number;
  merch: number | null;
  ticket: number | null;
  lat?: number;
  lng?: number;
};
// Outline of the contiguous United States for the 620 by 290 market map.
const US_OUTLINE =
  "M25 20L88 30H300L350 50L385 64L418 96L477 79L525 55L548 20L580 53L550 78L520 100L505 142L505 167L465 " +
  "207L490 260L463 268L436 225L385 218L350 230L325 218L285 238L270 268L243 252L225 218L200 231L170 " +
  "208L130 208L65 180L30 140L20 90L37 49Z";
export default function Growth({
  slug,
  base,
  days,
  rows,
  markets,
}: {
  slug: string;
  base: string;
  days: number;
  rows: ReturnType<typeof sources> | null;
  markets: Market[] | null;
}) {
  const [channel, setChannel] = useState("instagram");
  const [campaign, setCampaign] = useState("");
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState("");
  const url =
    base.replace(/\/$/, "") +
    "/go/" +
    encodeURIComponent(slug) +
    "?source=" +
    channel +
    "&campaign=" +
    campaign;
  const field = "rounded-xl border border-white/25 bg-slate-950 p-3";
  const filtered =
    markets?.filter((m) => m.name.includes(query.trim().toUpperCase())) ?? [];
  const dots = filtered.filter(
    (m) =>
      m.lat &&
      m.lng &&
      m.lat >= 24 &&
      m.lat <= 50 &&
      m.lng >= -125 &&
      m.lng <= -66,
  );
  return (
    <section
      id="growth"
      className="space-y-5 rounded-3xl border border-indigo-300/25 bg-gradient-to-br from-indigo-950 to-slate-950 p-5 text-sm"
    >
      <h2 className="text-xl font-semibold">Fan acquisition · {days} days</h2>
      <div className="flex flex-wrap gap-3">
        <select
          className={field}
          aria-label="Source"
          value={channel}
          onChange={(e) => {
            setChannel(e.target.value);
            setFeedback("");
          }}
        >
          {channels.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          className={field + " min-w-0 flex-1"}
          aria-label="Campaign code"
          placeholder="belmont-tour"
          maxLength={48}
          value={campaign}
          onChange={(e) => {
            setCampaign(e.target.value.toLowerCase());
            setFeedback("");
          }}
        />
      </div>
      {channel === "other" && campaign === "ambassadors" ? (
        <p>
          That code is reserved for ambassador invitations. Choose a different
          campaign code.
        </p>
      ) : validSource(channel, campaign, "link") ? (
        <div className="flex flex-wrap items-center gap-5">
          <QR url={url + "&via=qr"} />
          <div className="min-w-0 flex-1 basis-52">
            <p className="break-all text-indigo-100">{url}</p>
            <button
              className="my-3 rounded-full bg-white px-4 py-2 text-black"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setFeedback("Copied");
                } catch {
                  setFeedback("Select the URL above to copy it.");
                }
              }}
            >
              Copy link
            </button>{" "}
            <span role="status">{feedback}</span>
            <p>
              Print the QR for in-person placements. Scans are counted
              separately.
            </p>
          </div>
        </div>
      ) : (
        <p>
          Enter a public campaign code using letters, digits, hyphens or
          underscores. Leave out personal details.
        </p>
      )}
      <p className="text-white/75">
        Visits count a browser once per link every seven days and leave out
        pilot_qa_ test campaigns. Joins use the last tracked link on this
        browser within seven days, once per fan and artist. Recent totals can
        grow.
      </p>
      {rows === null
        ? "Reporting unavailable"
        : !rows.length
          ? "No tracked visits yet."
          : rows.map((r) => (
              <div
                key={r.label}
                className="flex flex-wrap justify-between gap-2 border-t border-white/15 pt-2"
              >
                <strong className="break-all">{r.label}</strong>
                <span>
                  {r.visits} visits · {r.joins} joins · {rate(r.joins, r.visits, "visits")}
                </span>
              </div>
            ))}
      <h2 className="pt-4 text-xl font-semibold">Tour markets</h2>
      <p>
        Ranked by active fans. Only cities with a region and at least five
        members appear. Buyer counts from one to four are hidden.
      </p>
      <input
        className={field + " w-full"}
        type="search"
        aria-label="Filter markets"
        placeholder="Find city or state"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!!dots.length && (
        <figure>
          <svg
            viewBox="0 0 620 290"
            className="w-full rounded-xl bg-black/20"
            aria-label="Contiguous US city locations"
          >
            <path
              fill="#293957"
              stroke="#8195bc"
              d={US_OUTLINE}
            />
            {dots.map((m) => (
              <g
                key={m.name}
                role="button"
                tabIndex={0}
                aria-label={m.name}
                className="cursor-pointer focus:stroke-white"
                onClick={() => setQuery(m.name)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setQuery(m.name);
                  }
                }}
              >
                <title>{m.name + " · " + m.members + " members"}</title>
                <circle
                  cx={15 + (m.lng! + 125) * 10}
                  cy={15 + (50 - m.lat!) * 10}
                  r={Math.min(14, 5 + Math.sqrt(m.members))}
                  fill="#67e8f9"
                  fillOpacity=".75"
                  stroke="white"
                />
              </g>
            ))}
          </svg>
          <figcaption>
            Approximate contiguous US map · Size shows membership. Select a dot
            to filter. Clear search to reset.
          </figcaption>
        </figure>
      )}
      {!markets
        ? "Market data unavailable"
        : !filtered.length
          ? "No qualifying markets match. Fans can add their city and state in Edit profile."
          : filtered.map((m) => (
              <div className="border-t border-white/15 pt-3" key={m.name}>
                <strong>{m.name}</strong>
                <p>
                  {m.members} members · {m.active} active ({percent(m.active, m.members)}) · Merch
                  buyers {m.merch ?? "<5"} · Ticket buyers {m.ticket ?? "<5"}
                </p>
              </div>
            ))}
    </section>
  );
}
