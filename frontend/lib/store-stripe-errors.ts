import Stripe from "stripe";

const { errors } = Stripe;

/**
 * Errors that mean the payment provider refused the request outright, so no
 * checkout session was created. An idempotency conflict is a different
 * class and is not listed, because an earlier request may have succeeded.
 */
const REJECTED_REQUEST_ERRORS = [
  errors.StripeInvalidRequestError,
  errors.StripeAuthenticationError,
  errors.StripePermissionError,
] as const;

/**
 * True only when the error shows that no session exists. Connection
 * errors, timeouts, server errors and anything unrecognised return false,
 * because the session may have been created before the failure.
 */
export function isSessionRejected(error: unknown): boolean {
  return REJECTED_REQUEST_ERRORS.some((kind) => error instanceof kind);
}
