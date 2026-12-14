import { test } from "node:test";
import assert from "node:assert/strict";
import { readReport } from "./read-report.ts";

test("a lower API row cap does not truncate results", async () => {
  const items = Array.from({ length: 1422 }, (_, i) => i);
  assert.deepEqual(await readReport(async (offset) => ({
    count: items.length, data: items.slice(offset, offset + 300), error: null,
  })), items);
});
test("partial results fail closed, while an empty report is valid", async () => {
  assert.equal(await readReport(async (offset) => ({ count: 2, data: offset ? [] : [1], error: null })), null);
  assert.equal(await readReport(async () => ({ count: 0, data: [], error: true })), null);
  assert.deepEqual(await readReport(async () => ({ count: 0, data: [], error: null })), []);
});
