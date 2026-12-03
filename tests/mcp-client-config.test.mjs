import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const toml = require("@iarna/toml");
const { CodexMcpConfigManager } = require("../src/main/mcp-client-config.cjs");

function harness(initialConfig = "") {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "workisland-codex-mcp-"));
  const configDir = path.join(homeDir, ".codex");
  const configPath = path.join(configDir, "config.toml");
  fs.mkdirSync(configDir, { recursive: true });
  if (initialConfig !== null) fs.writeFileSync(configPath, initialConfig, "utf8");
  const manager = new CodexMcpConfigManager({
    homeDir,
    // The cases below describe the macOS launcher. Windows CI must not pick
    // that up from process.platform; the win32 case sets platform itself.
    platform: "darwin",
    command: "/Applications/WorkIsland.app/Contents/MacOS/WorkIsland",
    serverPath: "/Applications/WorkIsland.app/Contents/Resources/app.asar/src/island/workisland-mcp/index.mjs",
    now: () => 1_800_000_000_000,
    detectClient: () => ({ installed: true, label: "Codex" })
  });
  return { homeDir, configPath, manager };
}

test("connect preserves unrelated Codex settings and creates a recoverable backup", () => {
  const original = `model = "gpt-5.6-sol"\n\n[mcp_servers.other]\ncommand = "other-server"\nargs = ["--safe"]\n`;
  const { configPath, manager, homeDir } = harness(original);

  const result = manager.connect();
  const parsed = toml.parse(fs.readFileSync(configPath, "utf8"));
  assert.equal(parsed.model, "gpt-5.6-sol");
  assert.deepEqual(parsed.mcp_servers.other, { command: "other-server", args: ["--safe"] });
  const launcherPath = path.join(homeDir, ".workisland", "workisland-mcp.sh");
  assert.deepEqual(parsed.mcp_servers.workisland, {
    command: launcherPath,
    args: [],
    env: { ELECTRON_RUN_AS_NODE: "1", WORKISLAND_MCP_CLIENT: "Codex" }
  });
  assert.equal(parsed.features.mcp_2026_07_28, true);
  // The launcher must self-set the env so a client that drops the env block
  // still starts Electron in node mode instead of popping the GUI.
  const launcher = fs.readFileSync(launcherPath, "utf8");
  assert.match(launcher, /export ELECTRON_RUN_AS_NODE=1/);
  assert.match(launcher, /exec '\/Applications\/WorkIsland\.app[^']*' '\/Applications\/WorkIsland\.app[^']*'/);
  // Windows stat does not report Unix execute bits, even after chmod 0o755.
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(launcherPath).mode & 0o111, 0o111, "launcher must be executable");
  }
  assert.equal(fs.readFileSync(result.backupPath, "utf8"), original);
  assert.equal(result.configured, true);
  assert.equal(manager.status([]).connectionState, "configured");
});

test("reconnecting updates one WorkIsland entry without duplicates", () => {
  const { configPath, manager } = harness("[mcp_servers.workisland]\ncommand = \"old\"\n");
  manager.connect();
  manager.connect();
  const text = fs.readFileSync(configPath, "utf8");
  assert.equal((text.match(/\[mcp_servers\.workisland\]/g) || []).length, 1);
  assert.equal(toml.parse(text).mcp_servers.workisland.command.endsWith("workisland-mcp.sh"), true);
});

test("disconnect removes only WorkIsland and keeps other MCP clients", () => {
  const { configPath, manager } = harness("[features]\nmcp_2026_07_28 = true\nunrelated = true\n\n[mcp_servers.other]\ncommand = \"other\"\n\n[mcp_servers.workisland]\ncommand = \"old\"\n");
  const result = manager.disconnect();
  const parsed = toml.parse(fs.readFileSync(configPath, "utf8"));
  assert.deepEqual(parsed.mcp_servers.other, { command: "other" });
  assert.equal(parsed.mcp_servers.workisland, undefined);
  assert.deepEqual(parsed.features, { mcp_2026_07_28: true, unrelated: true });
  assert.equal(result.configured, false);
});

test("invalid Codex TOML is never overwritten", () => {
  const invalid = "[mcp_servers.workisland\ncommand = broken";
  const { configPath, manager } = harness(invalid);
  assert.throws(
    () => manager.connect(),
    (error) => error.code === "CLIENT_CONFIG_INVALID"
  );
  assert.equal(fs.readFileSync(configPath, "utf8"), invalid);
});

test("status distinguishes configured from a real recent client call", () => {
  const { manager } = harness("");
  manager.connect();
  assert.equal(manager.status([]).connectionState, "configured");
  const connected = manager.status([{ timestamp: 1_800_000_000_000, client: "Codex", tool: "getSettings", result: "success" }]);
  assert.equal(connected.connectionState, "connected");
  assert.equal(connected.lastConnectedAt, 1_800_000_000_000);
});

test("manual configuration contains the same bounded stdio entry", () => {
  const { manager, homeDir } = harness(null);
  const manual = manager.manualConfiguration();
  assert.match(manual.toml, /\[mcp_servers\.workisland\]/);
  assert.equal(manual.entry.command.endsWith("workisland-mcp.sh"), true);
  const launcherPath = path.join(homeDir, ".workisland", "workisland-mcp.sh");
  assert.equal(fs.existsSync(launcherPath), true, "manual setup must materialize the launcher");
  assert.deepEqual(toml.parse(manual.toml).mcp_servers.workisland, manual.entry);
  assert.equal(toml.parse(manual.toml).features.mcp_2026_07_28, true);
});

test("windows keeps the binary entry because .sh launchers do not run there", () => {
  const { configPath, manager } = harness("");
  manager.platform = "win32";
  manager.connect();
  const parsed = toml.parse(fs.readFileSync(configPath, "utf8"));
  assert.deepEqual(parsed.mcp_servers.workisland, {
    command: "/Applications/WorkIsland.app/Contents/MacOS/WorkIsland",
    args: ["/Applications/WorkIsland.app/Contents/Resources/app.asar/src/island/workisland-mcp/index.mjs"],
    env: { ELECTRON_RUN_AS_NODE: "1", WORKISLAND_MCP_CLIENT: "Codex" }
  });
});
