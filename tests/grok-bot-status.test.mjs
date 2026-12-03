import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const {
  appAliveFromMarker,
  classifyGrokBot,
  decodeBase32,
  encodeBase32,
  inflightCountFromDocument,
  isRosterBlobName,
  rosterBotsFromDocument
} = require("../src/main/grok-bot-status.cjs");
const { createGrokBotWatcher } = require("../src/main/grok-bot-watcher.cjs");
const { GrokBotHookManager } = require("../src/main/hooks-grok-bot.cjs");

const ROSTER_KEY = "sand.client.slice.account.user.roster.last-roster";

test("roster filenames round-trip and transcript blobs are not roster files", () => {
  const filename = `${encodeBase32(ROSTER_KEY)}.blob`;
  assert.equal(decodeBase32(encodeBase32(ROSTER_KEY)), ROSTER_KEY);
  assert.equal(isRosterBlobName(filename), true);
  assert.equal(isRosterBlobName(`${encodeBase32("sand.client.slice.account.user.transcript.replicas.bot-1")}.blob`), false);
});

test("roster parsing keeps names and activity flags and drops conversation text", () => {
  const bots = rosterBotsFromDocument({
    value: {
      rows: [{
        id: "bot-1",
        name: "Research",
        lastActivityAt: 1_700_000_000_000,
        awaitingUserResponse: true,
        content: "secret prompt the island must not see"
      }]
    }
  });
  assert.deepEqual(bots, [{
    id: "bot-1",
    name: "Research",
    lastActivityAt: 1_700_000_000_000,
    awaitingUser: true
  }]);
  assert.equal(JSON.stringify(bots).includes("secret prompt"), false);
});

test("a closed Grok Bot client does not complete a quiet cloud task", () => {
  const now = 1_700_000_100_000;
  assert.equal(classifyGrokBot({
    lastActivityAt: now - 120_000,
    awaitingUser: false,
    appAlive: false,
    now,
    idleMs: 90_000
  }), "paused");
  assert.equal(classifyGrokBot({
    lastActivityAt: now - 120_000,
    awaitingUser: false,
    appAlive: true,
    now,
    idleMs: 90_000
  }), "idle");
  assert.equal(classifyGrokBot({
    lastActivityAt: now - 1_000,
    awaitingUser: true,
    appAlive: true,
    now,
    idleMs: 90_000
  }), "attention");
  assert.equal(appAliveFromMarker({ aliveAtMs: now - 5_000 }, now), true);
  assert.equal(inflightCountFromDocument({ inflightCount: 2, command: "secret command" }), 2);
});

test("the watcher reports roster activity without reading transcript blobs", () => {
  const home = mkdtempSync(join(tmpdir(), "workisland-grok-bot-"));
  const persistence = join(home, "Library", "Application Support", "Grok Bot", "sand-client-persistence");
  mkdirSync(persistence, { recursive: true });
  mkdirSync(join(home, ".grokbot"), { recursive: true });
  const now = 1_700_000_000_000;
  writeFileSync(join(home, "Library", "Application Support", "Grok Bot", "sand-session-marker.json"), JSON.stringify({ aliveAtMs: now }));
  writeFileSync(join(persistence, `${encodeBase32(ROSTER_KEY)}.blob`), JSON.stringify({
    value: {
      rows: [{ id: "bot-1", name: "Research", lastActivityAt: now - 1_000, content: "do not copy this prompt" }]
    }
  }));
  writeFileSync(join(persistence, `${encodeBase32("sand.client.slice.account.user.transcript.replicas.bot-1")}.blob`), JSON.stringify({
    value: { entries: [{ kind: "message", content: "transcript secret" }] }
  }));
  writeFileSync(join(home, ".grokbot", "local-exec-daemon.json"), JSON.stringify({ inflightCount: 1, command: "rm -rf secret" }));
  const events = [];
  let clock = now;
  const watcher = createGrokBotWatcher({ homeDir: home, platform: "darwin", now: () => clock, onEvent: (event) => events.push(event) });
  watcher.scan();
  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes("transcript secret"), false);
  assert.equal(serialized.includes("do not copy"), false);
  assert.equal(serialized.includes("rm -rf"), false);
  assert.equal(events.some((event) => event.type === "sessionStarted" && event.title === "Research"), true);
  assert.equal(events.some((event) => event.type === "activityUpdated" && event.activity === "Local tool"), true);
  assert.equal(events.some((event) => event.type === "jumpTargetUpdated" && event.jumpTarget.app === "Grok Bot"), true);

  clock = now + 120_000;
  writeFileSync(join(home, "Library", "Application Support", "Grok Bot", "sand-session-marker.json"), JSON.stringify({ aliveAtMs: clock }));
  const before = events.length;
  watcher.scan();
  assert.equal(events.slice(before).some((event) => event.type === "sessionCompleted"), true);
});

test("connecting Grok Bot requires a local install and stays unverified until an event", async () => {
  const home = mkdtempSync(join(tmpdir(), "workisland-grok-bot-mgr-"));
  const manager = new GrokBotHookManager(home);
  assert.equal(await manager.isAvailable(), false);
  await assert.rejects(manager.install(), /未检测到 Grok Bot/);
  mkdirSync(join(home, "Applications", "Grok Bot.app"), { recursive: true });
  await manager.install();
  const configured = await manager.checkHealth();
  assert.equal(configured.installed, true);
  assert.equal(configured.connectionState, "configured");
  await manager.recordEvent({ type: "sessionStarted", sessionId: "grok-bot-1" });
  const verified = await manager.checkHealth();
  assert.equal(verified.connectionState, "verified");
  await manager.uninstall();
  assert.equal((await manager.checkHealth()).installed, false);
});
