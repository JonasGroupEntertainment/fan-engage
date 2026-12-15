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

export type CheckoutSession = { id: string; url: string | null };

export type CheckoutSteps = {
  /** Creates the payment session for the reserved order. */
  createSession: () => Promise<CheckoutSession>;
  /** True only when the error shows that no session was created. */
  isSessionRejected: (error: unknown) => boolean;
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
 * Creates the payment session. A request the provider refused means no
 * session exists, so the reservation is released at once. Any other failure
 * may have created a session, so the same request is sent once more (the
 * caller's idempotency key returns that session). If the outcome is still
 * unknown the reservation is kept for the scheduled hold cleanup.
 */
async function openSession(
  steps: CheckoutSteps,
): Promise<CheckoutSession | null> {
  const { report } = steps;
  try {
    return await steps.createSession();
  } catch (error) {
    if (steps.isSessionRejected(error)) {
      report("checkout session was refused", error);
      await attempt(
        steps.releaseUnbound,
        "reservation was not released",
        report,
      );
      return null;
    }
    report("checkout session outcome unknown, asking again", error);
  }
  try {
    return await steps.createSession();
  } catch (error) {
    report(
      "checkout session outcome unknown, reservation kept for scheduled cleanup",
      error,
    );
    return null;
  }
}

/**
 * Starts checkout for an order that already holds one unit. Resolves to the
 * payment URL, or null when checkout could not start. Never throws.
 *
 * The unit goes back on sale straight away only when no payable session can
 * exist: the provider refused the request, or a session that could not be
 * recorded was closed first. The session is recorded at most once, and
 * never after a release.
 */
export async function startCheckout(
  steps: CheckoutSteps,
): Promise<string | null> {
  const { report } = steps;
  const session = await openSession(steps);
  if (!session) return null;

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
