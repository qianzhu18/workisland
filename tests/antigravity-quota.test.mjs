import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { parseAntigravityQuota, supportedVersion } = require("../src/main/antigravity-quota.cjs");

test("reads Gemini windows from a successful zero-turn Antigravity usage report", () => {
  const report = { status: "SUCCESS", num_turns: 0, command: { data: { groups: [
    { name: "Claude and GPT models", buckets: [{ window: "5h", remaining_fraction: 0.1 }] },
    { name: "Gemini Models", buckets: [
      { window: "weekly", remaining_fraction: 0.5, reset_time: "2026-12-08T00:00:00Z" },
      { window: "5h", remaining_fraction: 0.8, reset_time: "2026-12-07T05:00:00Z" }
    ] }
  ] } } };
  const quota = parseAntigravityQuota(report, Date.parse("2026-12-07T00:00:00Z"));
  assert.ok(Math.abs(quota.daily.usedPct - 20) < 1e-9);
  assert.equal(quota.daily.remaining, "5h0m");
  assert.equal(quota.weekly.usedPct, 50);
  assert.equal(quota.weekly.remaining, "1d0h");
  assert.equal(parseAntigravityQuota({ ...report, num_turns: 1 }), null);
  assert.equal(parseAntigravityQuota({ ...report, status: "ERROR" }), null);
});

test("rejects missing and invalid quota and only supports the dedicated command", () => {
  const wrap = buckets => ({ status: "SUCCESS", num_turns: 0, command: { data: { groups: [{ name: "Gemini Models", buckets }] } } });
  assert.equal(parseAntigravityQuota(wrap([{ window: "5h", remaining_fraction: null }])), null);
  assert.equal(parseAntigravityQuota(wrap([{ window: "5h", remaining_fraction: 2 }])), null);
  assert.equal(parseAntigravityQuota(wrap([{ window: "5h", remaining_fraction: 0, disabled: true }])), null);
  assert.equal(parseAntigravityQuota(wrap([{ window: "5h", remaining_fraction: 0 }])).daily.usedPct, 100);
  assert.equal(supportedVersion("1.5.21"), false);
  assert.equal(supportedVersion("1.5.22"), true);
  assert.equal(supportedVersion("1.5.22-rc.1"), false);
  assert.equal(supportedVersion("2.0.0"), false);
});
