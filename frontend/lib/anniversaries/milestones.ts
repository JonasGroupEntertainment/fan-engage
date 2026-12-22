/**
 * Milestone catalog for fan-artist anniversaries.
 *
 * Markers are stored as numeric values in `fan_anniversary_log` so the
 * unique-constraint can dedupe across whole-year and partial-year marks.
 *   - 0.083 = ~1 month  (30/365)
 *   - 0.5   = 6 months  (~180/365)
 *   - 1, 2, 3, … = whole years
 *
 * Point values reward longer fan tenure increasingly. Tunable here
 * without schema impact.
 */

export interface AnniversaryMilestone {
  /** Days from `followed_at` when this fires. */
  daysFromFollow: number;
  /** Numeric marker stored in fan_anniversary_log.anniversary_marker. */
  marker: number;
  /** Points awarded on this anniversary. */
  points: number;
  /** Short label used in the push notification. */
  label: string;
}

export const ANNIVERSARY_MILESTONES: AnniversaryMilestone[] = [
  { daysFromFollow: 30,    marker: 0.083, points: 25,   label: "1 month" },
  { daysFromFollow: 180,   marker: 0.5,   points: 75,   label: "6 months" },
  { daysFromFollow: 365,   marker: 1,     points: 200,  label: "1 year" },
  { daysFromFollow: 730,   marker: 2,     points: 500,  label: "2 years" },
  { daysFromFollow: 1095,  marker: 3,     points: 1000, label: "3 years" },
  { daysFromFollow: 1825,  marker: 5,     points: 2500, label: "5 years" },
];
