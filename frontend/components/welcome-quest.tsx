"use client";

import { useEffect, useState } from "react";
import RewardCelebration from "@/components/reward-celebration";
import Link from "next/link";

/**
 * First-visit celebration + starter quest, rendered on the artist page when
 * the fan lands with ?welcome=1 right after finishing onboarding.
 *
 * Dismissal is remembered per-artist in localStorage so the banner never
 * reappears on later visits even if the fan re-opens the welcome URL.
 */
export function WelcomeQuest({
  balance = null,
  artistName,
  artistSlug,
  accentFrom,
  accentTo,
}: {
  balance?: number | null;
  artistName: string;
  artistSlug: string;
  accentFrom: string;
  accentTo: string;
}) {
  const storageKey = `fanengage_welcome_dismissed:${artistSlug}`;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        if (!localStorage.getItem(storageKey)) setVisible(true);
      } catch {
        setVisible(true);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [storageKey]);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      // localStorage unavailable — banner just reappears next welcome visit
    }
  };

  // Amounts match the live awards: a post is +5 (award_community_post_points)
  // and the first one also earns the +25 First post badge; check-in is +25;
  // a verified referral pays the referrer +150.
  const quests = [
    {
      emoji: "💬",
      label: "Say hi in the community",
      points: 5,
      detail: "+25 First post badge",
      href: `/artists/${artistSlug}/community`,
    },
    {
      emoji: "📍",
      label: "Check in for today",
      points: 25,
      detail: null,
      href: `/artists/${artistSlug}/checkin`,
    },
    {
      emoji: "🤝",
      label: "Invite a friend",
      points: 150,
      detail: null,
      href: "/referrals",
    },
  ];

  return (
    <section
      className="relative overflow-hidden rounded-3xl border border-white/10 p-6 md:p-8"
      style={{
        backgroundImage: `linear-gradient(135deg, ${accentFrom}2e, #0f172a 55%, #000000)`,
      }}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss welcome"
        className="absolute right-4 top-4 rounded-full border border-white/20 inline-flex h-11 w-11 items-center justify-center text-sm text-white/60 hover:bg-white/10 hover:text-white"
      >
        ✕
      </button>

      <div className="flex flex-wrap items-center gap-4 pr-10">
        <div><RewardCelebration /></div>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-xs uppercase tracking-[0.2em] text-white/75">Welcome to the inner circle</p>
          <h2 className="mt-2 text-2xl font-semibold md:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
            You&apos;re in {artistName}&apos;s fan community!
          </h2>
          {balance != null && (
            <p className="mt-2 text-sm text-white/85">Your balance · <strong className="text-emerald-200">{balance.toLocaleString("en-US")} points</strong></p>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/me/card" className="inline-flex min-h-11 items-center rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-950">Open my fan card</Link>
        <Link href={`/artists/${artistSlug}/rewards`} className="inline-flex min-h-11 items-center rounded-full border border-white/40 px-5 py-2 text-sm font-semibold text-white">Explore rewards</Link>
      </div>
      <p className="mt-5 text-sm text-white/80">Choose your next move. Premium is required to redeem rewards.</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {quests.map((q) => (
          <Link
            key={q.label}
            href={q.href}
            className="group rounded-2xl border border-white/10 bg-black/40 p-4 transition hover:border-white/30 hover:bg-white/5"
          >
            <span className="text-xl" aria-hidden>
              {q.emoji}
            </span>
            <p className="mt-2 text-sm font-semibold text-white group-hover:text-white">
              {q.label}
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-300">
              +{q.points} pts{q.detail ? ` · ${q.detail}` : ""}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
