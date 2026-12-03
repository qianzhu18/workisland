"use strict";

const path = require("node:path");

// Grok Bot's Electron client mirrors account metadata as base32-named JSON
// blobs. The roster names each bot and carries activity / attention flags.
// Transcript replica blobs hold conversation text and are never opened.
const BASE32_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
const ROSTER_KEY = /^sand\.client\.slice\.account\..+\.roster\.last-roster$/;
const MIN_TIMESTAMP_MS = Date.UTC(2020, 0, 1);
const MAX_TIMESTAMP_MS = Date.UTC(2100, 0, 1);

function encodeBase32(text) {
  const bytes = Buffer.from(String(text), "utf8");
  let value = 0;
  let bits = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(value >>> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function decodeBase32(name) {
  if (typeof name !== "string" || !name) return null;
  const bytes = [];
  let value = 0;
  let bits = 0;
  for (const char of name) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) return null;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function persistenceDir(homeDir, platform = process.platform) {
  if (platform === "darwin") return path.join(homeDir, "Library", "Application Support", "Grok Bot", "sand-client-persistence");
  if (platform === "win32") {
    const appData = process.env.APPDATA || path.join(homeDir, "AppData", "Roaming");
    return path.join(appData, "Grok Bot", "sand-client-persistence");
  }
  return path.join(homeDir, ".config", "Grok Bot", "sand-client-persistence");
}

function sessionMarkerPath(homeDir, platform = process.platform) {
  return path.join(path.dirname(persistenceDir(homeDir, platform)), "sand-session-marker.json");
}

function isRosterBlobName(filename) {
  if (typeof filename !== "string" || !filename.endsWith(".blob")) return false;
  const key = decodeBase32(filename.slice(0, -".blob".length));
  return Boolean(key && ROSTER_KEY.test(key));
}

function timestampOf(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const ms = value > 0 && value < MIN_TIMESTAMP_MS ? value * 1000 : value;
  return ms >= MIN_TIMESTAMP_MS && ms < MAX_TIMESTAMP_MS ? ms : null;
}

function rosterBotsFromDocument(parsed) {
  const rows = parsed?.value?.rows;
  if (!Array.isArray(rows)) return [];
  const bots = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id) continue;
    const name = typeof row.name === "string" && row.name.trim() ? row.name.trim() : id;
    bots.push({
      id,
      name: name.slice(0, 80),
      lastActivityAt: timestampOf(row.lastActivityAt ?? row.updatedAt ?? row.lastActivityAtMs),
      awaitingUser: row.awaitingUserResponse === true || row.awaiting_user_response === true
    });
  }
  return bots;
}

function inflightCountFromDocument(parsed) {
  const count = parsed?.inflightCount;
  return Number.isInteger(count) && count > 0 ? count : 0;
}

function appAliveFromMarker(parsed, now, windowMs = 60_000) {
  const aliveAt = timestampOf(parsed?.aliveAtMs ?? parsed?.startedAtMs);
  return aliveAt !== null && now - aliveAt >= 0 && now - aliveAt <= windowMs;
}

// unknown: no activity stamp, so do not invent a running task.
// attention: the client says the bot is waiting on the person.
// running: the client is open and the bot was active inside the idle window.
// idle: the client is still open and the bot has gone quiet — safe to complete.
// paused: the client is closed. Cloud work may still be running, so do not complete.
function classifyGrokBot({ lastActivityAt, awaitingUser, appAlive, now, idleMs }) {
  if (awaitingUser) return "attention";
  if (!lastActivityAt) return "unknown";
  if (now - lastActivityAt < idleMs) return "running";
  return appAlive ? "idle" : "paused";
}

function grokBotInstallRoots(homeDir) {
  return [
    persistenceDir(homeDir),
    path.join(homeDir, ".grokbot"),
    path.join("/Applications", "Grok Bot.app"),
    path.join(homeDir, "Applications", "Grok Bot.app")
  ];
}

module.exports = {
  appAliveFromMarker,
  classifyGrokBot,
  decodeBase32,
  encodeBase32,
  grokBotInstallRoots,
  inflightCountFromDocument,
  isRosterBlobName,
  persistenceDir,
  rosterBotsFromDocument,
  sessionMarkerPath
};
