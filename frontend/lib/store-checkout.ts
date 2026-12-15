/**
 * Decisions for starting a store checkout. Pure module, so it runs in unit
 * tests.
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
