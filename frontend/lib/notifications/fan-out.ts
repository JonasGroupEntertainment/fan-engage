import { chunk } from "../supabase/page-all.ts";

/** Fans notified at the same time. Each one is a handful of small queries. */
export const FANS_AT_ONCE = 25;

/**
 * Run `work` for every id, `size` at a time. One failure does not stop the
 * rest. Returns the errors so the caller can report them.
 */
export async function inBatches(
  ids: readonly string[],
  size: number,
  work: (id: string) => Promise<void>,
): Promise<unknown[]> {
  const failures: unknown[] = [];
  for (const part of chunk(ids, size)) {
    const results = await Promise.allSettled(part.map(async (id) => work(id)));
    for (const r of results) {
      if (r.status === "rejected") failures.push(r.reason);
    }
  }
  return failures;
}

/** Fans who use the app first, so a capped or cut-short send reaches them. */
export function activeFirst(ids: readonly string[], active: ReadonlySet<string>): string[] {
  return [
    ...ids.filter((id) => active.has(id)),
    ...ids.filter((id) => !active.has(id)),
  ];
}
