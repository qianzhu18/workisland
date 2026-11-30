"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  appAliveFromMarker,
  classifyGrokBot,
  inflightCountFromDocument,
  isRosterBlobName,
  persistenceDir,
  rosterBotsFromDocument,
  sessionMarkerPath
} = require("./grok-bot-status.cjs");

const SCAN_INTERVAL_MS = 5_000;
const IDLE_COMPLETE_MS = 90_000;

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function createGrokBotWatcher({
  homeDir = os.homedir(),
  platform = process.platform,
  logger = { info() {}, debug() {} },
  onEvent = () => {},
  scanIntervalMs = SCAN_INTERVAL_MS,
  idleMs = IDLE_COMPLETE_MS,
  now = Date.now
} = {}) {
  const bots = new Map();
  let timer = null;

  function emit(event) {
    onEvent({ tool: "grok-bot", timestamp: now(), ...event });
  }

  function ensureSession(bot) {
    const sessionId = `grok-bot-${bot.id}`;
    let known = bots.get(bot.id);
    if (!known) {
      known = { sessionId, phase: "", title: bot.name, announcedTool: false };
      bots.set(bot.id, known);
      emit({
        type: "sessionStarted",
        sessionId,
        title: bot.name,
        detectionSource: "grok-bot-roster"
      });
      emit({
        type: "jumpTargetUpdated",
        sessionId,
        jumpTarget: { app: "Grok Bot", sessionId }
      });
      logger.info?.("[GrokBotWatcher]", `bot active: ${bot.id}`);
    } else if (bot.name && known.title !== bot.name) {
      known.title = bot.name;
    }
    return known;
  }

  function scan() {
    const currentTime = now();
    const directory = persistenceDir(homeDir, platform);
    let names = [];
    try {
      names = fs.readdirSync(directory);
    } catch {
      names = [];
    }
    const roster = [];
    for (const name of names) {
      if (!isRosterBlobName(name)) continue;
      const parsed = readJson(path.join(directory, name));
      roster.push(...rosterBotsFromDocument(parsed));
    }
    const inflight = inflightCountFromDocument(readJson(path.join(homeDir, ".grokbot", "local-exec-daemon.json")));
    const appAlive = appAliveFromMarker(readJson(sessionMarkerPath(homeDir, platform)), currentTime);
    const live = new Set();
    let toolTarget = null;

    for (const bot of roster) {
      const phase = classifyGrokBot({
        lastActivityAt: bot.lastActivityAt,
        awaitingUser: bot.awaitingUser,
        appAlive,
        now: currentTime,
        idleMs
      });
      if (phase === "unknown") continue;
      if ((phase === "idle" || phase === "paused") && !bots.has(bot.id)) continue;
      live.add(bot.id);
      const known = ensureSession(bot);
      if (phase === "attention" && known.phase !== "attention") {
        emit({
          type: "permissionRequested",
          sessionId: known.sessionId,
          permissionRequest: {
            id: `${known.sessionId}-attention`,
            sessionId: known.sessionId,
            toolName: "Grok Bot",
            toolInput: "Confirm in Grok Bot",
            riskLevel: "medium",
            approvalMode: "terminalNative"
          }
        });
      } else if (known.phase === "attention" && phase !== "attention") {
        emit({ type: "permissionResolved", sessionId: known.sessionId });
      }
      if (phase === "running" || phase === "attention") {
        if (!toolTarget || (bot.lastActivityAt || 0) > (toolTarget.lastActivityAt || 0)) toolTarget = bot;
      }
      if (phase === "idle" && known.phase !== "idle") {
        emit({ type: "sessionCompleted", sessionId: known.sessionId, isSessionEnd: false });
        logger.info?.("[GrokBotWatcher]", `bot idle: ${bot.id}`);
      }
      known.phase = phase;
    }

    if (inflight > 0 && toolTarget) {
      const known = bots.get(toolTarget.id);
      if (known && !known.announcedTool) {
        known.announcedTool = true;
        emit({
          type: "activityUpdated",
          sessionId: known.sessionId,
          activity: "Local tool"
        });
      }
    } else {
      for (const known of bots.values()) known.announcedTool = false;
    }

    for (const [id, known] of bots) {
      if (live.has(id) || known.phase === "idle") continue;
      // The roster dropped a bot while the client is open. That is a local
      // removal, not proof the cloud task finished, so leave the card up
      // only while the client itself is gone.
      if (!appAlive) continue;
      emit({ type: "sessionCompleted", sessionId: known.sessionId, isSessionEnd: true });
      bots.delete(id);
    }
  }

  return {
    start() {
      if (timer) return;
      scan();
      timer = setInterval(scan, scanIntervalMs);
      timer.unref?.();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      bots.clear();
    },
    scan,
    botCount() {
      return bots.size;
    }
  };
}

module.exports = { createGrokBotWatcher, IDLE_COMPLETE_MS, SCAN_INTERVAL_MS };
