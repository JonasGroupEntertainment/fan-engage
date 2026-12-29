/**
 * Check for picking a challenge winner. Pure, so it is unit tested
 * directly. `entry` is the row read from community_challenge_entries.
 */
export type ChallengeEntryRef = { post_id: string; fan_id: string };

/** True when the entry exists, belongs to the post, and was made by the fan. */
export function isEntryOfChallenge(
  entry: ChallengeEntryRef | null | undefined,
  postId: string,
  fanId: string,
): boolean {
  if (!entry || !postId || !fanId) return false;
  return entry.post_id === postId && entry.fan_id === fanId;
}
