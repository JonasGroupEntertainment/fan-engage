import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { intelligence, type Inputs } from "./fan-value.ts";
import {
  NOW,
  emptyInputs,
  largeInputs,
  smallInputs,
} from "./fan-value/test-fixtures.ts";

// Pins the complete report for fixed inputs, including the order of every list
// and map, so a restructure of the calculation cannot change a figure unnoticed.
// To record a deliberate change run with UPDATE_FAN_VALUE_SNAPSHOT=1.
const snapshotUrl = new URL(
  "./fan-value-characterization.snapshot.json",
  import.meta.url,
);

function serialize(value: unknown) {
  return JSON.stringify(
    value,
    (_key, item) => {
      if (item instanceof Map) return { map: [...item] };
      if (typeof item === "number" && !Number.isFinite(item))
        return { number: String(item) };
      return item;
    },
    1,
  );
}

const cases: Record<string, () => Inputs> = {
  empty: emptyInputs,
  small: smallInputs,
  large: largeInputs,
};

function report() {
  return serialize(
    Object.fromEntries(
      Object.entries(cases).map(([name, build]) => [
        name,
        intelligence(build(), NOW),
      ]),
    ),
  );
}

test("the full report matches the recorded snapshot for each fixture", () => {
  const actual = report();
  if (process.env.UPDATE_FAN_VALUE_SNAPSHOT === "1")
    writeFileSync(snapshotUrl, actual + "\n");
  const expected = readFileSync(snapshotUrl, "utf8").trimEnd();
  assert.deepEqual(JSON.parse(actual), JSON.parse(expected));
  assert.equal(actual, expected);
});

test("the large fixture reaches every branch the report can show", () => {
  const result = intelligence(largeInputs(), NOW);
  const labels = new Set(result.fans.flatMap((f) => [...f.labels.keys()]));
  const details = new Set(result.fans.flatMap((f) => [...f.labels.values()]));
  assert.equal(labels.size, 6);
  for (const detail of [
    "Previous purchase",
    "Saved edition",
    "Category follow",
  ])
    assert.ok(details.has(detail));
  assert.ok(
    result.evidence.rising.hits > 0 && result.evidence.cooling.hits > 0,
  );
  assert.ok(result.emerging.length > 0);
  assert.ok(result.groups.some((g) => g.benchmark !== null));
  assert.ok(result.groups.some((g) => g.benchmark === null));
  assert.ok(result.sources.some((c) => c.test));
  assert.ok(result.sources.some((c) => !c.test));
  assert.ok(result.unattributed > 0 && result.unattributed < result.total);
});

test("intelligence leaves its inputs untouched", () => {
  const input = largeInputs();
  const before = structuredClone(input);
  intelligence(input, NOW);
  assert.deepEqual(input, before);
});
