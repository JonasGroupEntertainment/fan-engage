/**
 * Decisions for starting a store checkout. Pure module: every outside call
 * (payments, database, logging) is passed in, so it runs in unit tests.
 */
import { adultGate } from "./age-gate.ts";

/** Store page `?status=` values shown when a buyer cannot continue on age. */
export type AgeBlock = "adult" | "birthdate";

/**
 * Store purchases are for buyers 18 and older. Returns null when the stored
 * "YYYY-MM-DD" birth date shows an adult, "adult" when it shows a younger
 * buyer, and "birthdate" when no usable date is on file.
 */
export function ageBlock(
  storedBirthDate: unknown,
  now: Date = new Date(),
): AgeBlock | null {
  const iso = typeof storedBirthDate === "string" ? storedBirthDate : null;
  const gate = adultGate(iso, now);
  if (gate === "ok") return null;
  return gate === "adult_only" ? "adult" : "birthdate";
}

export type CheckoutSteps = {
  /** Creates the payment session for the reserved order. */
  createSession: () => Promise<{ id: string; url: string | null }>;
  /** Records the session against the reserved order. */
  bindSession: (sessionId: string) => Promise<void>;
  /** Closes the payment session so it can no longer be paid. */
  expireSession: (sessionId: string) => Promise<void>;
  /** Releases a reservation that has no session recorded. */
  releaseUnbound: () => Promise<void>;
  /** Releases a reservation whose session has been closed. */
  releaseSession: (sessionId: string) => Promise<void>;
  report: (message: string, error: unknown) => void;
};

/** Runs a cleanup step. Returns false, after reporting, when it fails. */
async function attempt(
  action: () => Promise<void>,
  message: string,
  report: CheckoutSteps["report"],
): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (error) {
    report(message, error);
    return false;
  }
}

/**
 * Starts checkout for an order that already holds one unit. Resolves to the
 * payment URL, or null when checkout could not start. Never throws.
 *
 * When checkout cannot start, the unit goes back on sale straight away so
 * the buyer can retry. A session that was created but could not be recorded
 * is closed first. If it cannot be closed the reservation is kept and the
 * scheduled hold cleanup settles it later.
 */
export async function startCheckout(
  steps: CheckoutSteps,
): Promise<string | null> {
  const { report } = steps;
  let session: { id: string; url: string | null };
  try {
    session = await steps.createSession();
  } catch (error) {
    report("checkout session was not created", error);
    await attempt(steps.releaseUnbound, "reservation was not released", report);
    return null;
  }

  const sessionId = session.id;
  const isBound = await attempt(
    () => steps.bindSession(sessionId),
    "checkout session was not recorded",
    report,
  );
  if (isBound) return session.url;

  const isClosed = await attempt(
    () => steps.expireSession(sessionId),
    "checkout session was not closed, reservation kept for scheduled cleanup",
    report,
  );
  if (isClosed) {
    await attempt(
      () => steps.releaseSession(sessionId),
      "reservation was not released",
      report,
    );
  }
  return null;
}
