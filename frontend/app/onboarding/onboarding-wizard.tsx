"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { safeAppPath } from "@/lib/safe-app-path";
import { LAUNCH_COMMUNITY_ID } from "@/lib/launch-catalog";
import { resolveOnboardArtist, withArtistParam } from "@/lib/onboarding/artist-param";
import FirstSessionChecklist from "@/components/first-session-checklist";
import { first72hFromFanState } from "@/lib/first-72h";
import { onboardingClientGate } from "@/lib/session-presence";
import {
  EMPTY_PHONE_SMS_MESSAGE,
  hasSendablePhone,
  smsSendBlockedReason,
} from "@/lib/sms-send-gate";
import { SmsConsentCopy } from "@/components/sms-consent-copy";
import { SMS_GUARDIAN_CHECKBOX, SMS_GUARDIAN_MESSAGE } from "@/lib/age-gate";
import { EMAIL_CONSENT_TEXT } from "@/lib/marketing-consent";
import { trackGaEvent } from "@/lib/analytics/ga-browser";

type Field = {
  label: string;
  name: string;
  placeholder?: string;
  type: "text" | "email" | "tel" | "radio";
  options?: string[];
  otherOptionLabel?: string;
  otherFieldName?: string;
  otherPlaceholder?: string;
  required?: boolean;
  readOnly?: boolean;
  hint?: string;
};

const GENERIC_FINISH_ERROR =
  "Could not save your profile. Refresh this page and try again.";

/** Server-validated `?artist=<slug>` (active row in public.artists). */
export type LockedArtist = { slug: string; name: string };

const MUSIC_OUTLET_OPTIONS = [
  "Spotify",
  "Apple Music",
  "Amazon Music",
  "TikTok",
  "YouTube",
  "Radio",
  "Other",
];

const steps: { title: string; description: string; fields: Field[] }[] = [
  {
    title: "Fan Profile",
    description: "Capture the basics so the experience can personalize immediately.",
    fields: [
      {
        label: "Preferred name",
        name: "firstName",
        placeholder: "Taylor",
        type: "text",
        required: true,
      },
      {
        label: "Email",
        name: "email",
        placeholder: "taylor@email.com",
        type: "email",
        readOnly: true,
        hint: "From your account.",
      },
      {
        label: "City & state",
        name: "city",
        placeholder: "Austin, TX",
        type: "text",
      },
    ],
  },
  {
    title: "Interests",
    description: "Fans choose what they care about—rewards, marketplace drops, live moments.",
    fields: [
      {
        // One tap, not a blank box (port of BEP #199). As a required
        // free-text field this is where BEP's new members stopped joining.
        label: "What are you most interested in?",
        name: "interest",
        type: "radio",
        options: ["Rewards", "VIP perks", "Merch & drops", "Live events", "A bit of everything"],
        required: true,
      },
      {
        label: "Where do you listen to music most?",
        name: "musicOutlet",
        type: "radio",
        options: MUSIC_OUTLET_OPTIONS,
        otherOptionLabel: "Other",
        otherFieldName: "musicOutletOther",
        otherPlaceholder: "Tell us your favorite outlet",
      },
    ],
  },
  {
    title: "Access & Loyalty",
    description: "Tie their phone and socials to automate points + referrals.",
    fields: [
      {
        label: "Phone number",
        name: "phone",
        placeholder: "+1 (615) 555-0123",
        type: "tel",
        hint: "Recommended — unlocks SMS perks for artist drops, events, and rewards.",
      },
      {
        label: "TikTok or Instagram handle",
        name: "handle",
        placeholder: "@fanexperience",
        type: "text",
      },
    ],
  },
];

export default function OnboardingWizard({
  initialEmail = "",
  initialPhone = "",
  initialSmsConsent = false,
  needsSmsGuardian = false,
  sessionConfirmed = false,
  lockedArtist = null,
}: {
  initialEmail?: string;
  initialPhone?: string;
  /** True when this fan already opted in (for example on the public signup form). */
  initialSmsConsent?: boolean;
  /** Ages 13 to 17 who have not ticked the separate text permission yet. */
  needsSmsGuardian?: boolean;
  sessionConfirmed?: boolean;
  /**
   * Artist the fan is joining, from a validated `?artist=<slug>`. When set it
   * wins over `?ref=` for the community join; `?ref=` still carries the
   * referrer's code. Null keeps the previous ref / RaeLynn behaviour.
   */
  lockedArtist?: LockedArtist | null;
}) {
  const router = useRouter();
  // Server page already confirmed a session and passed the email. Starting
  // at "ready" with that email avoids the Loading… → wizard swap that
  // caused SSR/client hydration flakes.
  const serverConfirmed = sessionConfirmed || Boolean(initialEmail);
  const [authGate, setAuthGate] = useState<"checking" | "signed-out" | "ready">(
    serverConfirmed ? "ready" : "checking",
  );
  const [signupHref, setSignupHref] = useState("/signup?ref=raelynn&next=%2Fonboarding");
  const [loginHref, setLoginHref] = useState("/login?next=/onboarding");
  const [stepIndex, setStepIndex] = useState(0);
  const [formState, setFormState] = useState<Record<string, string>>(() => {
    const state: Record<string, string> = {};
    if (initialEmail) state.email = initialEmail;
    if (initialPhone) state.phone = initialPhone;
    return state;
  });
  const [smsStatus, setSmsStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [smsMessage, setSmsMessage] = useState(
    hasSendablePhone(initialPhone)
      ? "Ready to send the confirmation text."
      : EMPTY_PHONE_SMS_MESSAGE,
  );
  const [finishStatus, setFinishStatus] = useState<"idle" | "saving" | "error">("idle");
  const [finishMessage, setFinishMessage] = useState(GENERIC_FINISH_ERROR);
  const [tosConsent, setTosConsent] = useState(false);
  // The moment the fan ticked the Terms box. Sent as the consent time so
  // the server never has to invent one.
  const [tosConsentAt, setTosConsentAt] = useState<string | null>(null);
  const [smsConsent, setSmsConsent] = useState(initialSmsConsent);
  // Marketing email is its own box and always starts unticked.
  const [emailConsent, setEmailConsent] = useState(false);
  const [smsParentChecked, setSmsParentChecked] = useState(false);
  // Tracks whether the email field was successfully auto-prefilled from
  // auth.users. When true, the field stays readOnly (no risk of typo
  // changing what's already on the account). When false, the field is
  // editable + required so anonymous visitors / OAuth-without-email
  // sessions / timed-out sessions can still complete onboarding.
  const [emailAutoFilled, setEmailAutoFilled] = useState(Boolean(initialEmail));

  const currentStep = steps[stepIndex];
  const progress = useMemo(() => ((stepIndex + 1) / steps.length) * 100, [stepIndex]);

  // Never paint the wizard for signed-out guests (deep links / old homepage
  // CTAs). Show a clear “create account first” gate instead of a silent bounce.
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const rawNext = searchParams.get("next");
    const next = safeAppPath(rawNext) ?? "/onboarding";
    const ref = searchParams.get("ref");
    const artistSlug = lockedArtist?.slug ?? null;
    const signupParams = new URLSearchParams({ next });
    if (ref) signupParams.set("ref", ref);
    else signupParams.set("ref", artistSlug ?? LAUNCH_COMMUNITY_ID);
    if (artistSlug) signupParams.set("artist", artistSlug);
    setSignupHref(`/signup?${signupParams.toString()}`);
    const onboardingReturn =
      next === "/onboarding" && ref
        ? `/onboarding?ref=${encodeURIComponent(ref)}`
        : next;
    setLoginHref(
      `/login?next=${encodeURIComponent(
        next === "/onboarding"
          ? withArtistParam(onboardingReturn, artistSlug)
          : onboardingReturn,
      )}`,
    );

    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) {
        setFormState((prev) => ({ ...prev, email: user.email ?? "" }));
        setEmailAutoFilled(true);
      }
      setAuthGate(
        onboardingClientGate({
          serverConfirmed,
          clientUser: user,
        }),
      );
    });
  }, [initialEmail, serverConfirmed, lockedArtist]);

  const handleInput = (name: string, value: string) => {
    setFormState((prev) => ({ ...prev, [name]: value }));
    if (name === "phone" && !value.trim()) setSmsConsent(false);
    if (name === "phone") {
      setSmsMessage(
        hasSendablePhone(value)
          ? "Ready to send the confirmation text."
          : EMPTY_PHONE_SMS_MESSAGE,
      );
    }
  };

  /**
   * Resolves the music outlet selection. If the user picked "Other" and
   * filled in the freeform text, returns that text; otherwise returns the
   * selected option (or null if nothing was picked).
   */
  const resolveMusicOutlet = (): string | null => {
    const sel = formState.musicOutlet;
    if (!sel) return null;
    if (sel === "Other") {
      const other = formState.musicOutletOther?.trim();
      return other && other.length > 0 ? other : "Other";
    }
    return sel;
  };

  /**
   * Returns true if all required fields in the current step are filled.
   * Drives the disabled state of the "Continue" button.
   *
   * Special case: the email field is treated as required when it's
   * editable (i.e. auth prefill failed). The Field type's `required`
   * flag stays false so the asterisk doesn't render in the prefilled
   * case, but we gate Continue on the typed-in value here.
   */
  const canAdvanceCurrentStep = (): boolean => {
    return currentStep.fields.every((field) => {
      if (field.name === "email" && !emailAutoFilled) {
        const v = formState.email?.trim() ?? "";
        // Basic email shape; server-side validation is the real gate.
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      }
      if (!field.required) return true;
      if (field.type === "radio") {
        const sel = formState[field.name];
        if (!sel) return false;
        if (sel === field.otherOptionLabel) {
          return Boolean(field.otherFieldName && formState[field.otherFieldName]?.trim());
        }
        return true;
      }
      return Boolean(formState[field.name]?.trim());
    });
  };

  const nextStep = () => setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
  const prevStep = () => setStepIndex((prev) => Math.max(prev - 1, 0));

  const readRefCodes = () => {
    const refFromUrl =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("ref") ?? undefined
        : undefined;
    const refFromCookie =
      typeof document !== "undefined"
        ? document.cookie
            .split("; ")
            .find((c) => c.startsWith("fanengage_ref="))
            ?.split("=")[1]
        : undefined;
    return { refFromUrl, refFromCookie, refCode: refFromUrl ?? refFromCookie };
  };

  /**
   * Onboard payload. SMS opt-in is sent only when the fan ticked the SMS
   * box, and the consent time is the moment they ticked the Terms box.
   * The server sets the consent version from its own constant.
   */
  const buildOnboardBody = () => {
    const { refFromUrl, refCode } = readRefCodes();
    // ?artist= (validated server-side) picks the community; ?ref= stays the
    // referrer's code (and, on older Join-CTA links, the artist slug).
    const { slug: communitySlug } = resolveOnboardArtist({
      lockedArtist: lockedArtist?.slug,
      refFromUrl,
      defaultSlug: LAUNCH_COMMUNITY_ID,
    });
    const textsConsented =
      hasSendablePhone(formState.phone) &&
      smsConsent &&
      (!needsSmsGuardian || smsParentChecked);
    return JSON.stringify({
      firstName: formState.firstName,
      city: formState.city,
      phone: formState.phone,
      handle: formState.handle,
      musicOutlet: resolveMusicOutlet(),
      interest: formState.interest,
      referralCode: refCode,
      communitySlug,
      smsOptedIn: textsConsented,
      smsConsent: textsConsented,
      smsParentConsent: needsSmsGuardian && smsParentChecked,
      emailConsent: Boolean(formState.email) && emailConsent,
      consentAcceptedAt: tosConsent && tosConsentAt ? tosConsentAt : undefined,
    });
  };

  /** Sends the confirmation text to the fan's own saved number. */
  const sendConfirmationText = () =>
    fetch("/api/fan-engage/sms", { method: "POST" });

  function reportFoundingClaim(body: unknown) {
    if (!body || typeof body !== "object") return;
    if ((body as { foundingClaimed?: unknown }).foundingClaimed !== true) return;
    trackGaEvent("founding_claim", { method: "onboarding" });
  }

  const handleSmsOptIn = async () => {
    const blocked = smsSendBlockedReason(formState.phone);
    if (blocked) {
      setSmsStatus("error");
      setSmsMessage(blocked);
      return;
    }
    if (!smsConsent) {
      setSmsStatus("error");
      setSmsMessage("Tick the SMS consent box before we text you.");
      return;
    }
    if (needsSmsGuardian && !smsParentChecked) {
      setSmsStatus("error");
      setSmsMessage(SMS_GUARDIAN_MESSAGE);
      return;
    }

    try {
      setSmsStatus("loading");
      setSmsMessage("Sending confirmation text...");

      // Save the number and the SMS consent first. The SMS route only texts
      // the fan's own stored number after the opt-in is recorded.
      const onboardRes = await fetch("/api/fan-engage/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: buildOnboardBody(),
      });
      if (!onboardRes.ok) {
        throw new Error(`Saving SMS consent failed (${onboardRes.status})`);
      }
      reportFoundingClaim(await onboardRes.json().catch(() => null));

      const response = await sendConfirmationText();
      if (!response.ok) {
        throw new Error("Failed to send SMS");
      }

      setSmsStatus("success");
      setSmsMessage("Confirmation text delivered. Fan is live in the journey.");

      // Fire-and-forget Mailchimp subscribe, and only after the email box
      // was ticked (the server checks the saved consent record too). It must
      // not block the SMS success path if Mailchimp is not configured.
      if (formState.email && emailConsent) {
        fetch("/api/fan-engage/mailchimp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formState.email,
            firstName: formState.firstName,
            tags: formState.interest ? [formState.interest] : undefined,
          }),
        }).catch((err) => {
          console.warn("Mailchimp subscribe did not complete:", err);
        });
      }
    } catch (error) {
      console.error(error);
      setSmsStatus("error");
      setSmsMessage("We could not send the text. Double-check the number and try again.");
    }
  };

  /**
   * Final-step submit: persists the profile, awards the signup bonus, sends
   * the Mailchimp SMS (if a phone is provided), fires the email subscribe, and routes
   * home. Doesn't require a phone — the wizard shouldn't dead-end on an
   * optional field.
   */
  const handleFinish = async () => {
    if (needsSmsGuardian && smsConsent && !smsParentChecked) {
      setFinishStatus("error");
      setFinishMessage(SMS_GUARDIAN_MESSAGE);
      return;
    }
    try {
      setFinishStatus("saving");

      const { refFromCookie } = readRefCodes();
      const onboardRes = await fetch("/api/fan-engage/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: buildOnboardBody(),
      });

      if (!onboardRes.ok) {
        const body = (await onboardRes.json().catch(() => null)) as { error?: string } | null;
        setFinishMessage(
          onboardRes.status === 400 && body?.error ? body.error : GENERIC_FINISH_ERROR,
        );
        throw new Error(`Onboarding save failed (${onboardRes.status})`);
      }
      setFinishMessage(GENERIC_FINISH_ERROR);

      if (refFromCookie && typeof document !== "undefined") {
        document.cookie = "fanengage_ref=; path=/; max-age=0";
      }

      // Only a fan who ticked the email box joins the mailing list. The
      // server checks the saved consent record too.
      if (formState.email && emailConsent) {
        const tags = ["welcome"];
        if (formState.interest) tags.push(formState.interest);
        fetch("/api/fan-engage/mailchimp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formState.email,
            firstName: formState.firstName,
            tags,
          }),
        }).catch((err) => console.warn("Mailchimp subscribe did not complete:", err));
      }

      // Text only a fan who ticked the SMS box, and only once.
      if (hasSendablePhone(formState.phone) && smsConsent && smsStatus !== "success") {
        sendConfirmationText().catch((err) =>
          console.warn("Mailchimp SMS did not complete:", err),
        );
      }

      // Prefer the artist welcome celebration (first points moment). If signup
      // carried an explicit in-app destination (community / rewards / premium),
      // honor that after onboard so preview-banner funnels still land correctly.
      const onboardData = (await onboardRes.json().catch(() => null)) as
        | { communityJoined?: string | null; foundingClaimed?: boolean }
        | null;
      reportFoundingClaim(onboardData);
      const rawReturn =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const returnTo = safeAppPath(rawReturn);

      if (returnTo) {
        router.push(returnTo);
      } else if (onboardData?.communityJoined) {
        router.push(`/artists/${onboardData.communityJoined}?welcome=1`);
      } else {
        router.push("/onboarding/mission");
      }
      router.refresh();
    } catch (error) {
      console.error(error);
      setFinishStatus("error");
    }
  };

  const isLastStep = stepIndex === steps.length - 1;
  const stepValid = canAdvanceCurrentStep();

  if (authGate === "checking") {
    return (
      <main className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-6 py-12">
        <div className="glass-card p-8 text-center text-sm text-white/60">Loading…</div>
      </main>
    );
  }

  if (authGate === "signed-out") {
    return (
      <main className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center gap-6 px-6 py-12">
        <div className="glass-card space-y-6 p-8">
          <div className="space-y-2">
            <p className="text-sm uppercase tracking-wide text-white/60">Fan Engage</p>
            <h1
              className="text-2xl font-semibold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Create your fan account first
            </h1>
            <p className="text-sm text-white/70">
              Join with email to unlock your artist experience — points, drops,
              backstage moments, and rewards. Takes about a minute.
            </p>
          </div>
          <Link
            href={signupHref}
            className="inline-flex w-full items-center justify-center rounded-full bg-gradient-to-r from-aurora to-ember px-4 py-3 text-sm font-semibold text-white shadow-glass"
          >
            Create account →
          </Link>
          <p className="text-center text-sm text-white/60">
            Already a fan?{" "}
            <Link
              href={loginHref}
              className="text-white underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-black text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-12 lg:flex-row">
        <section className="w-full max-w-3xl rounded-3xl border border-white/10 bg-black/40 p-8">
          <div className="flex items-center justify-between text-sm uppercase tracking-[0.3em] text-white/60">
            <span>Onboarding wizard</span>
            <span>{Math.round(progress)}% complete</span>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} />
          </div>

          <div className="mt-8 space-y-6">
            {lockedArtist && (
              <div
                data-testid="onboarding-locked-artist"
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm"
              >
                <Star className="shrink-0 text-amber-300" size={16} />
                <p className="text-white/80">
                  You&apos;re joining{" "}
                  <span className="font-semibold text-white">{lockedArtist.name}</span>
                  &apos;s Fan Experience. Finish these steps to follow {lockedArtist.name} and
                  claim your first points.
                </p>
              </div>
            )}
            <div>
              <p className="text-sm uppercase tracking-wide text-white/60">Step {stepIndex + 1}</p>
              <h1 className="mt-2 text-3xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
                {currentStep.title}
              </h1>
              <p className="mt-2 text-white/70">{currentStep.description}</p>
            </div>

            <div className="space-y-4">
              {currentStep.fields.map((field) => {
                if (field.type === "radio" && field.options) {
                  const selected = formState[field.name] ?? "";
                  const isOther = selected === field.otherOptionLabel;
                  return (
                    <div key={field.name} className="block text-sm text-white/80">
                      <p>
                        {field.label}
                        {field.required && <span className="ml-1 text-rose-300">*</span>}
                      </p>
                      <div className="mt-2 space-y-2">
                        {field.options.map((opt) => (
                          <label
                            key={opt}
                            className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 hover:bg-white/10"
                          >
                            <input
                              type="radio"
                              name={field.name}
                              value={opt}
                              checked={selected === opt}
                              onChange={() => handleInput(field.name, opt)}
                              className="h-4 w-4 accent-aurora"
                            />
                            <span className="text-white/90">{opt}</span>
                          </label>
                        ))}
                        {isOther && field.otherFieldName && (
                          <input
                            type="text"
                            value={formState[field.otherFieldName] ?? ""}
                            onChange={(event) =>
                              handleInput(field.otherFieldName!, event.target.value)
                            }
                            placeholder={field.otherPlaceholder ?? "Other"}
                            className="mt-2 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/40 focus:border-white/40 focus:outline-none"
                          />
                        )}
                      </div>
                    </div>
                  );
                }
                return (
                  <label key={field.name} className="block text-sm text-white/80">
                    <span>
                      {field.label}
                      {field.required && <span className="ml-1 text-rose-300">*</span>}
                    </span>
                    {(() => {
                      // Email is the only field with a runtime-overridable
                      // readOnly. When auth prefill found an email, lock
                      // it (no risk of typos changing the account email).
                      // When prefill failed, leave it editable so the fan
                      // can actually type their email and proceed.
                      const fieldReadOnly =
                        field.readOnly &&
                        (field.name !== "email" || emailAutoFilled);
                      return (
                        <input
                          type={field.type}
                          value={formState[field.name] ?? ""}
                          onChange={(event) => handleInput(field.name, event.target.value)}
                          placeholder={field.placeholder}
                          readOnly={fieldReadOnly}
                          required={
                            field.required ||
                            (field.name === "email" && !emailAutoFilled)
                          }
                          className={`mt-2 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/40 focus:border-white/40 focus:outline-none ${
                            fieldReadOnly ? "cursor-not-allowed text-white/60" : ""
                          }`}
                        />
                      );
                    })()}
                    {field.hint && (
                      <span className="mt-1 block text-xs text-white/50">
                        {field.name === "email" && !emailAutoFilled
                          ? "We'll use this to send your weekly digest and confirmations."
                          : field.hint}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            {isLastStep && (
              <div className="space-y-2 rounded-2xl bg-black/30 p-4 text-xs text-white/75">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={tosConsent}
                    onChange={(e) => {
                      setTosConsent(e.target.checked);
                      setTosConsentAt(e.target.checked ? new Date().toISOString() : null);
                    }}
                    className="mt-0.5 h-4 w-4 accent-aurora"
                  />
                  <span>
                    I agree to the{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noreferrer"
                      className="text-aurora underline"
                    >
                      Terms of Service
                    </a>{" "}
                    and{" "}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noreferrer"
                      className="text-aurora underline"
                    >
                      Privacy Policy
                    </a>
                    .
                  </span>
                </label>
                {formState.email && (
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      name="email-consent"
                      checked={emailConsent}
                      onChange={(e) => setEmailConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-aurora"
                    />
                    <span>{EMAIL_CONSENT_TEXT}</span>
                  </label>
                )}
                {formState.phone && needsSmsGuardian && (
                  <label className="flex items-start gap-3 py-1">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        name="sms-parent-consent"
                        checked={smsParentChecked}
                        onChange={(e) => setSmsParentChecked(e.target.checked)}
                        className="h-5 w-5 accent-aurora"
                      />
                    </span>
                    <span className="text-sm text-white/70">{SMS_GUARDIAN_CHECKBOX}</span>
                  </label>
                )}
                {formState.phone && (
                  <label className="flex items-start gap-3 py-1">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        checked={smsConsent}
                        onChange={(e) => setSmsConsent(e.target.checked)}
                        className="h-5 w-5 accent-aurora"
                      />
                    </span>
                    <SmsConsentCopy linkClassName="text-aurora underline" />
                  </label>
                )}
              </div>
            )}

            {isLastStep && (
          <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3 text-sm text-white/70">
              <Star className="text-amber-300" size={18} />
              <p>SMS double opt-in</p>
            </div>
            <p className="mt-3 text-sm text-white/60">
              {hasSendablePhone(formState.phone)
                ? smsMessage
                : EMPTY_PHONE_SMS_MESSAGE}
            </p>
            <button
              onClick={handleSmsOptIn}
              className="mt-4 rounded-full border border-white/30 px-4 py-2 text-sm text-white/80 disabled:opacity-40 disabled:cursor-not-allowed"
              disabled={
                smsStatus === "loading" || !hasSendablePhone(formState.phone) || !smsConsent
              }
              aria-disabled={
                smsStatus === "loading" || !hasSendablePhone(formState.phone) || !smsConsent
              }
            >
              {smsStatus === "loading" ? "Sending..." : "Send confirmation text"}
            </button>
            {smsStatus === "success" && (
              <p className="mt-2 text-sm text-emerald-300">Opt-in confirmed via Mailchimp.</p>
            )}
            {smsStatus === "error" && (
              <p className="mt-2 text-sm text-rose-300">Issue sending SMS. Try again.</p>
            )}
          </div>
            )}

            <div className="flex flex-col gap-2 pt-4">
              <div className="flex items-center justify-between gap-4">
                <button
                  className="text-sm text-white/60 disabled:opacity-30"
                  disabled={stepIndex === 0}
                  onClick={prevStep}
                >
                  Back
                </button>
                {isLastStep ? (
                  <button
                    onClick={handleFinish}
                    disabled={finishStatus === "saving" || !tosConsent}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-aurora to-ember px-6 py-3 text-sm font-semibold text-white shadow-glass transition hover:brightness-110 disabled:opacity-50"
                  >
                    {finishStatus === "saving" ? "Saving…" : "Finish onboarding"}
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <button
                    onClick={nextStep}
                    disabled={!stepValid}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Continue <ArrowRight size={16} />
                  </button>
                )}
              </div>
              {isLastStep && (
                <p className="text-right text-xs text-white/50">
                  By joining you agree to the{" "}
                  <Link href="/rewards-terms" className="text-aurora underline">
                    Rewards Terms
                  </Link>
                  .
                </p>
              )}
              {!isLastStep && !stepValid && (
                <p className="text-right text-xs text-white/50">
                  Fill in the required fields (
                  <span className="text-rose-300">*</span>) to continue.
                </p>
              )}
            </div>
            {finishStatus === "error" && (
              <p role="alert" className="text-sm text-rose-300">
                {finishMessage}
              </p>
            )}
          </div>

</section>

        <aside className="flex-1 space-y-6">
          <FirstSessionChecklist
            variant="onboarding"
            progress={first72hFromFanState({
              hasProfile: Boolean(formState.firstName?.trim()),
              followCount: 0,
              badgeCount: 0,
              referralCount: 0,
            })}
          />
        </aside>
      </div>
    </div>
  );
}
