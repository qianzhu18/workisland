"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const promises = require("node:fs/promises");
const { grokBotInstallRoots } = require("./grok-bot-status.cjs");

const VERIFIED_EVENTS = new Set(["sessionStarted", "activityUpdated", "permissionRequested", "sessionCompleted"]);

function grokBotAvailable(homeDir) {
  return grokBotInstallRoots(homeDir).some((candidate) => {
    try { return fs.existsSync(candidate); } catch { return false; }
  });
}

class GrokBotHookManager {
  agentId = "grok-bot";

  constructor(homeDir = os.homedir()) {
    this.homeDir = homeDir;
    this.manifestPath = path.join(homeDir, ".flux", "grok-bot-manifest.json");
  }

  async readManifest() {
    try { return JSON.parse(await promises.readFile(this.manifestPath, "utf8")); } catch { return null; }
  }

  async isAvailable() {
    return grokBotAvailable(this.homeDir);
  }

  async install() {
    if (!grokBotAvailable(this.homeDir)) {
      throw new Error("未检测到 Grok Bot。安装并打开一次 Grok Bot 后再连接");
    }
    const previous = await this.readManifest();
    await promises.mkdir(path.dirname(this.manifestPath), { recursive: true });
    const manifest = {
      owned: true,
      installedAt: previous?.installedAt || new Date().toISOString(),
      ...(previous?.lastVerifiedAt ? { lastVerifiedAt: previous.lastVerifiedAt, lastEventType: previous.lastEventType } : {})
    };
    await promises.writeFile(this.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  }

  async uninstall() {
    await promises.unlink(this.manifestPath).catch(() => {});
  }

  async recordEvent(event) {
    if (!VERIFIED_EVENTS.has(event?.type)) return;
    const manifest = await this.readManifest();
    if (!manifest?.owned || manifest.lastVerifiedAt) return;
    await promises.writeFile(this.manifestPath, `${JSON.stringify({
      ...manifest,
      lastVerifiedAt: new Date().toISOString(),
      lastEventType: event.type
    }, null, 2)}\n`, "utf8");
  }

  async checkHealth() {
    const available = grokBotAvailable(this.homeDir);
    const manifest = await this.readManifest();
    if (!available) {
      return {
        agentId: this.agentId,
        installed: false,
        available: false,
        connectionState: "disconnected",
        issues: ["未检测到 Grok Bot"],
        manifestPath: this.manifestPath
      };
    }
    const installed = manifest?.owned === true;
    const verified = installed && Boolean(manifest.lastVerifiedAt);
    return {
      agentId: this.agentId,
      installed,
      available: true,
      connectionState: installed ? (verified ? "verified" : "configured") : "disconnected",
      issues: installed ? (verified ? [] : ["已连接 Grok Bot；打开客户端并让一个 Bot 开始工作后自动完成验证"]) : ["Grok Bot 尚未连接"],
      manifestPath: this.manifestPath,
      lastVerifiedAt: manifest?.lastVerifiedAt,
      lastEventType: manifest?.lastEventType
    };
  }
}

module.exports = { GrokBotHookManager, grokBotAvailable };
