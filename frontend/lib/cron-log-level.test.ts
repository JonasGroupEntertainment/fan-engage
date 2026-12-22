import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCronLog, emitCronLog, type CronLogEventName } from "./cron-observability.ts";

function levelUsed(event: CronLogEventName): string[] {
  const used: string[] = [];
  const { log, error } = console;
  console.log = () => void used.push("log");
  console.error = () => void used.push("error");
  try {
    emitCronLog(buildCronLog({ job: "drops-notifier", event }));
  } finally {
    console.log = log;
    console.error = error;
  }
  return used;
}

describe("emitCronLog", () => {
  it("logs a healthy run as information and only a failure as an error", () => {
    assert.deepEqual(levelUsed("start"), ["log"]);
    assert.deepEqual(levelUsed("finish"), ["log"]);
    assert.deepEqual(levelUsed("failure"), ["error"]);
  });
});
