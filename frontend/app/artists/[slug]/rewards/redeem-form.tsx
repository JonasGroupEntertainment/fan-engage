"use client";

import { useEffect, useRef, useState } from "react";
import RewardCelebration from "@/components/reward-celebration";
import { redeemRewardAction } from "./actions";
import ShareButton from "@/components/share-button";
import type { RewardShareMessages } from "@/lib/reward-share";
import { FAN_FIELD_LIMITS } from "@/lib/fan-field-limits";

interface RedeemFormProps {
  rewardId: string;
  rewardTitle: string;
  pointCost: number;
  /** Artist slug from the route — used to build the share URL. */
  artistSlug: string;
  /** Artist display name — used in the share message body. */
  artistName: string;
  /**
   * What the success state shares (lib/reward-share.ts rewardShareMessages).
   * It names the reward and links to its share page only for a reward that
   * may be shown publicly; otherwise it says "a fan reward" and links to
   * the artist's page. Worked out by the rewards page.
   */
  share: Pick<RewardShareMessages, "url" | "redeemedTitle" | "redeemedText">;
  /** Current fan's profile handle — used to link to /fans/<handle>
   *  from the success state so the fan can see their updated profile. */
  fanHandle?: string | null;
  onSuccess: () => void;
  onClose: () => void;
}

export function RedeemForm({
  rewardId,
  rewardTitle,
  pointCost,
  artistSlug,
  artistName,
  share,
  fanHandle,
  onSuccess,
  onClose,
}: RedeemFormProps) {
  const [deliveryDetails, setDeliveryDetails] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Phase: shareability sprint adds a "redeemed" success view that lets
  // the fan share the win before closing the modal. Previously the modal
  // just closed silently on success — felt like "did anything happen?"
  const [redeemed, setRedeemed] = useState(false);

  const dialog = useRef<HTMLDialogElement>(null);
  const successTitle = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (redeemed) successTitle.current?.focus();
  }, [redeemed]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current || redeemed) return;
    submitting.current = true;
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append("rewardId", rewardId);
    formData.append("deliveryDetails", deliveryDetails);
    formData.append("communitySlug", artistSlug);

    let result: Awaited<ReturnType<typeof redeemRewardAction>>;
    try {
      result = await redeemRewardAction(formData);
    } catch {
      setError("We couldn’t confirm your redemption. Close this window and refresh the rewards page to check Your Recent Redemptions before trying again.");
      setLoading(false);
      submitting.current = false;
      return;
    }

    if (result.error) {
      setError(result.error);
      submitting.current = false;
      setLoading(false);
      return;
    }

    // Show the success/share state instead of closing immediately.
    setRedeemed(true);
    setLoading(false);
  }

  return (
    <dialog
      ref={dialog}
      aria-label={redeemed ? "Redemption confirmed" : "Redeem " + rewardTitle}
      onCancel={(event) => {
        event.preventDefault();
        if (loading) return;
        if (redeemed) onSuccess();
        else onClose();
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-slate-950 text-white p-0 shadow-xl backdrop:bg-black/60"
    >
      <div className="p-5 sm:p-6">
        {redeemed ? (
          // ─── Success state ──────────────────────────────────────────
          // Big "you got it" moment with a share CTA. The notification
          // trigger fires server-side via redeemRewardAction → the fan
          // also sees the redemption land in their inbox; this UI just
          // closes the loop visually before they leave the page.
          <div className="text-center">
            <RewardCelebration />
            <h2 ref={successTitle} tabIndex={-1} className="text-xl font-semibold outline-none">Redeemed!</h2>
            <p className="mt-1 text-sm text-white/70">
              {rewardTitle}
            </p>
            <p className="mt-1 text-xs text-white/50">
              {pointCost.toLocaleString()} points spent. {artistName} will be in
              touch about delivery. It is saved, so there is no need to redeem again.
            </p>

            <div className="mt-6 flex flex-col items-center gap-3">
              <ShareButton
                title={share.redeemedTitle}
                text={share.redeemedText}
                url={share.url}
                label="Share this drop"
                variant="primary"
              />
              {fanHandle && (
                <a
                  href={`/fans/${fanHandle}`}
                  className="text-xs text-white/65 underline hover:text-white"
                >
                  View your updated profile →
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setRedeemed(false);
                  onSuccess();
                }}
                className="min-h-11 w-full rounded-full px-5 py-2 text-sm font-semibold bg-white text-slate-950"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          // ─── Original confirm-and-redeem form ───────────────────────
          <>
            <h2 className="text-lg font-semibold">{rewardTitle}</h2>
            <p className="mt-1 text-sm text-white/60">
              Cost: {pointCost.toLocaleString()} points
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="delivery-details" className="block text-xs font-medium uppercase tracking-wide text-white/80">
                  Delivery Details (optional)
                </label>
                <textarea
                  id="delivery-details"
                  value={deliveryDetails}
                  onChange={(e) => setDeliveryDetails(e.target.value)}
                  placeholder="E.g., shirt size, shipping address hint, etc."
                  aria-describedby={error ? "redeem-form-error" : "delivery-details-hint"}
                  className="mt-2 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white placeholder-white/40 focus:border-white/30 focus:outline-none"
                  rows={3}
                  maxLength={FAN_FIELD_LIMITS.deliveryDetails}
                />
                <p id="delivery-details-hint" className="sr-only">
                  Optional details the artist needs to fulfill this reward, such as size or shipping address.
                </p>
              </div>

              {error && (
                <div id="redeem-form-error" role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div className="flex gap-2 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="min-h-11 flex-1 rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-white/80 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-11 flex-1 rounded-lg bg-gradient-to-r from-purple-500 to-blue-500 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? "Redeeming..." : "Confirm Redeem"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
