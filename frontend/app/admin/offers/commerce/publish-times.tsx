import { LocalTime } from "@/components/local-time";
import type { PublishPlan } from "@/lib/store-window";

/**
 * Tells the admin, before publishing, when the Superfan window opens and
 * when everyone else can buy. Renders nothing for products without early
 * access.
 */
export function PublishTimes({
  plan,
  hasBeenOnSale,
}: {
  plan: PublishPlan;
  hasBeenOnSale: boolean;
}) {
  if (!plan.generalAccessAt) return null;
  if (plan.isWindowTooShort) {
    return (
      <p className="text-amber-200">
        Cannot publish yet. Superfans get the first 24 hours after publishing,
        and sales close before general access would begin. Turn off Superfan
        early access in the display settings, or create a new edition that
        closes later.
      </p>
    );
  }
  const lead = plan.isRestartedAtPublish
    ? "The Superfan window opens the moment you publish. If you publish now: Superfan window opens "
    : hasBeenOnSale
      ? "This edition has been on sale before, so its original times stand. Superfan window opened "
      : "Superfan window opens ";
  return (
    <p className="text-amber-200">
      {lead}
      <LocalTime iso={plan.opensAt} /> · General access begins{" "}
      <LocalTime iso={plan.generalAccessAt} />
    </p>
  );
}
