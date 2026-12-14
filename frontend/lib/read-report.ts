// Use the exact count, even when the service returns fewer rows than requested.
// A failed or inconsistent read must never be reported as a zero or partial total.
export async function readReport<T>(fetchPage: (from: number, to: number) => PromiseLike<{
  data: T[] | null; count: number | null; error: unknown;
}>) {
  const rows: T[] = [];
  let total: number | null = null;
  do {
    const result = await fetchPage(rows.length, rows.length + 499);
    if (result.error || !result.data || result.count == null) return null;
    total ??= result.count;
    if (result.count !== total || (!result.data.length && rows.length < total)) return null;
    rows.push(...result.data);
  } while (rows.length < total);
  return rows.length === total ? rows : null;
}
