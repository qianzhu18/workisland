"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execFileAsync = promisify(execFile);

// Only the dedicated, non-interactive command introduced in 1.5.22 is used.
function supportedVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return !!match && +match[1] === 1 && (+match[2] > 5 || (+match[2] === 5 && +match[3] >= 22));
}

function parseAntigravityQuota(data, now = Date.now()) {
  if (data?.status !== "SUCCESS" || data?.num_turns !== 0) return null;
  const groups = data?.command?.data?.groups ?? data?.data?.groups ?? data?.groups;
  if (!Array.isArray(groups)) return null;
  const group = groups.find(g => /gemini/i.test(g?.name || ""));
  if (!Array.isArray(group?.buckets)) return null;
  const periods = {};
  for (const bucket of group.buckets) {
    const fraction = bucket?.remaining_fraction;
    if (bucket.disabled || typeof fraction !== "number" || !Number.isFinite(fraction) || fraction < 0 || fraction > 1) continue;
    const window = String(bucket.window || "").toLowerCase();
    const slot = window === "5h" ? "daily" : window === "weekly" ? "weekly" : null;
    if (!slot || periods[slot]) continue;
    const reset = Date.parse(bucket.reset_time);
    const minutes = Number.isFinite(reset) ? Math.max(0, Math.ceil((reset - now) / 60000)) : 0;
    const remaining = minutes > 0 ? (minutes >= 1440 ? `${Math.floor(minutes / 1440)}d${Math.floor(minutes % 1440 / 60)}h` : minutes >= 60 ? `${Math.floor(minutes / 60)}h${minutes % 60}m` : `${minutes}m`) : "-";
    periods[slot] = { total: slot === "daily" ? "5h" : "7d", usedPct: (1 - fraction) * 100, remaining };
  }
  if (!periods.daily && !periods.weekly) return null;
  const empty = { total: "-", usedPct: 0, remaining: "-" };
  return { daily: periods.daily || empty, weekly: periods.weekly || empty, capturedAt: now };
}

async function readAntigravityQuota() {
  const candidates = [path.join(os.homedir(), ".local", "bin", process.platform === "win32" ? "agy.exe" : "agy"), "agy"];
  for (const executable of candidates) {
    if (executable !== "agy" && !fs.existsSync(executable)) continue;
    try {
      const env = { ...process.env };
      delete env.ELECTRON_RUN_AS_NODE;
      const options = { timeout: 15000, maxBuffer: 1024 * 1024, windowsHide: true, env };
      const { stdout: version } = await execFileAsync(executable, ["--version"], options);
      if (!supportedVersion(version)) return null;
      const { stdout } = await execFileAsync(executable, ["usage", "--json"], options);
      return parseAntigravityQuota(JSON.parse(stdout));
    } catch { /* Missing, signed out, unsupported or unavailable. */ }
  }
  return null;
}

module.exports = { parseAntigravityQuota, readAntigravityQuota, supportedVersion };
