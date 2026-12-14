"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FIRST_72H_BODY,
  FIRST_72H_STEPS,
  FIRST_72H_TITLE,
  FIRST_SESSION_DISMISS_KEY,
  first72hStepDone,
  shouldShowFirstSessionChecklist,
  type First72hProgress,
} from "@/lib/first-72h";

/**
 * Post-join First 72 hours checklist. Same program as /referrals —
 * shown on signed-in home (sticky, dismissible) and onboarding.
 */
export default function FirstSessionChecklist({
  progress,
  variant = "home",
}: {
  progress: First72hProgress;
  variant?: "home" | "onboarding";
}) {
  const [dismissed, setDismissed] = useState(false);
  const [ready, setReady] = useState(variant === "onboarding");

  useEffect(() => {
    if (variant === "onboarding") return;
    const id = window.setTimeout(() => {
      try {
        setDismissed(localStorage.getItem(FIRST_SESSION_DISMISS_KEY) === "1");
      } catch {
        setDismissed(false);
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [variant]);

  if (!ready) return null;
  if (
    !shouldShowFirstSessionChecklist(
      progress,
      variant === "home" && dismissed,
    )
  ) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(FIRST_SESSION_DISMISS_KEY, "1");
    } catch {
      // localStorage unavailable — banner just reappears next visit
    }
  };

  const doneCount = FIRST_72H_STEPS.filter((step) =>
    first72hStepDone(step.id, progress),
  ).length;

  const nextStep = FIRST_72H_STEPS.find((step) => !first72hStepDone(step.id, progress));

  return (
    <section
      className="relative overflow-hidden rounded-3xl border border-aurora/40 bg-gradient-to-br from-aurora/20 via-slate-900 to-ember/20 p-4 sm:p-6 shadow-glass"
      aria-label={FIRST_72H_TITLE}
    >
      {variant === "home" && (
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss first 72 hours checklist"
          className="absolute right-4 top-4 rounded-full border border-white/20 inline-flex min-h-11 min-w-11 items-center justify-center text-sm text-white/80 hover:bg-white/10 hover:text-white"
        >
          ✕
        </button>
      )}

      <p className="text-xs uppercase pr-12 tracking-[0.2em] text-white/70">
        {FIRST_72H_TITLE}
      </p>
      <h2
        className="mt-2 text-2xl font-semibold"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Your first session
      </h2>
      <p className="mt-2 max-w-xl text-sm text-white/75">{FIRST_72H_BODY}</p>
      <p className="mt-3 text-xs text-white/80">
        {doneCount} of {FIRST_72H_STEPS.length} done
      </p>

      <div role="progressbar" aria-label="First session progress" aria-valuenow={doneCount}
        aria-valuemin={0} aria-valuemax={FIRST_72H_STEPS.length}
        className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-orange-300 motion-safe:transition-all"
          style={{ width: `${100 * doneCount / FIRST_72H_STEPS.length}%` }} />
      </div>

      <ol className="mt-5 space-y-3">
        {FIRST_72H_STEPS.map((step, index) => {
          const done = first72hStepDone(step.id, progress);
          return (
            <li
              key={step.id}
              className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${
                done
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-white/10 bg-black/30"
              }`}
            >
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  done ? "bg-emerald-500 text-white" : "bg-white/10 text-white/70"
                }`}
              >
                {done ? "✓" : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{step.id === nextStep?.id && <span className="mr-2 inline-block rounded-full bg-white px-2 py-0.5 text-xs text-slate-950">Up next</span>}{step.title}</p>
                <p className="mt-0.5 text-xs text-white/60">{step.description}</p>
                {!done && (
                  <Link
                    href={step.href}
                    className="mt-2 inline-flex min-h-11 items-center rounded-full border border-white/30 px-4 py-2 text-sm font-medium text-white hover:bg-white/10 focus-visible:outline-2"
                  >
                    {step.cta} →
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
