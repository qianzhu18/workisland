import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../src/renderer/settings-app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../src/renderer/island/renderer/settings.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/renderer/settings-app.css", import.meta.url), "utf8");

test("Settings initializes localization and offers a live system language preference", () => {
  assert.match(html, /<script type="module" src="\.\.\/\.\.\/settings-app\.js"><\/script>/);
  assert.match(source, /import \{[^}]*initializeI18n[^}]*onLocaleChange[^}]*setLanguagePreference[^}]*t[^}]*\} from "\.\/shared\/i18n\.js"/s);
  assert.match(source, /await initializeI18n\(api\)/);
  assert.match(source, /onLocaleChange\(\(\) => \{/);
  assert.match(source, /select\([^,]+,\s*\[\s*\["system"/s);
  assert.match(source, /\["zh-CN"/);
  assert.match(source, /\["en"/);
  assert.match(source, /setLanguagePreference\(value, api\)/);
  assert.match(source, /t\("settings\.general\.language\.title"\)/);
});

test("appearance settings present only solid and remembered image materials", () => {
  assert.match(source, /appearance-settings-model\.mjs/);
  for (const material of ["solid", "image"]) {
    assert.match(source, new RegExp(`settings\\.appearance\\.background\\.material\\.${material}\\.title`));
  }
  const materialEntries = source.match(/const ISLAND_APPEARANCE_MATERIALS = \[([\s\S]*?)\n\];/)?.[1] || "";
  assert.doesNotMatch(materialEntries, /material\.glass\.title/);
  assert.match(source, /rememberedImageAppearance\(state\.settings\)/);
  assert.match(source, /if \(remembered\)[\s\S]{0,240}lastIslandImageAppearance: remembered/);
  assert.match(source, /getRecentIslandBackgroundImage/);
  assert.match(source, /classList\.add\("appearance-material-card"/);
  assert.match(source, /selectIslandBackgroundImage/);
  assert.match(source, /getIslandBackgroundImage/);
  assert.match(source, /showIslandBackgroundCropper/);
  assert.match(source, /installCroppedIslandBackground/);
  assert.match(source, /canvas\.toDataURL\("image\/png"\)/);
  assert.match(source, /canvas\.height = 600/);
  assert.match(css, /aspect-ratio:740\/300/);
  assert.match(css, /max-height:calc\(100vh - 28px\)/);
  assert.match(source, /appearance-crop-zoom-button/);
  assert.match(source, /imageDim/);
  assert.match(source, /opacity\.min = "0"/);
  assert.match(source, /await save\(\{ islandAppearance:/);
  assert.match(source, /await save\(\{ islandAppearance:[\s\S]{0,300}renderPage\(\)/);
});

test("appearance materials use a compact text selector without decorative thumbnails", () => {
  assert.match(css, /\.appearance-materials\s*\{/);
  assert.match(css, /\.appearance-material-card\.is-active/);
  assert.match(css, /\.appearance-background-section \.setting-row/);
  assert.match(source, /appearance-reset/);
  assert.doesNotMatch(source, /appearance-material-visual/);
  assert.doesNotMatch(css, /\.appearance-material-visual/);
  assert.match(css, /\.appearance-image-preview/);
  assert.match(css, /\.appearance-crop-overlay/);
  assert.match(css, /\.appearance-crop-stage/);
  assert.match(css, /:focus-visible/);
});

test("Agent descriptions wrap instead of truncating long guidance", () => {
  const rule = css.match(/\.agent-detail\s*\{([^}]*)\}/)?.[1] || "";
  assert.match(rule, /white-space:\s*normal/);
  assert.match(rule, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(rule, /white-space:\s*nowrap/);
  assert.doesNotMatch(rule, /overflow:\s*hidden/);
  assert.doesNotMatch(rule, /text-overflow:\s*ellipsis/);
});

test("general settings expose all completion notification duration options", () => {
  assert.match(source, /t\("settings\.general\.behavior\.completionDuration\.title"\)/);
  for (const seconds of [5, 10, 20, 30]) {
    assert.match(source, new RegExp(`\\["${seconds}", t\\("settings\\.duration\\.seconds", \\{ count: ${seconds} \\}\\)\\]`));
  }
  assert.match(source, /save\(\{ completionPopupDurationSec: Number\(v\) \}\)/);
});

test("workstation settings expose every productivity module and local privacy policy", () => {
  for (const key of ["shelf.title", "clipboard.title", "terminal.title", "clearSessions.title", "clearSessions.description", "clipboard.limit.title", "clipboard.retention.title", "terminal.directory.title", "terminal.commands.title"]) {
    assert.match(source, new RegExp(`t\\("settings\\.general\\.${key.replaceAll(".", "\\.")}"\\)`));
  }
  assert.match(source, /save\(\{ fileShelfEnabled: v \}\)/);
  assert.match(source, /save\(\{ clipboardHistoryEnabled: v \}\)/);
  assert.match(source, /save\(\{ terminalEnabled: v \}\)/);
  assert.match(source, /save\(\{ clearSessionsEnabled: v \}\)/);
  assert.match(source, /terminalSavedCommands/);
  assert.match(source, /t\("common\.delete"\)/);
  assert.match(source, /await save\([\s\S]*terminalSavedCommands:[\s\S]*renderPage\(\)/);
  assert.match(source, /selectDirectory/);
  assert.match(source, /terminal-command-editor/);
  assert.doesNotMatch(source, /window\.prompt/);
  assert.match(css, /\.terminal-command-editor/);
});

test("Island behavior lets users choose the toolbox page shown after reopening", () => {
  assert.match(source, /t\("settings\.general\.behavior\.reopen\.title"\)/);
  assert.match(source, /t\("settings\.general\.behavior\.reopen\.agent"\)/);
  assert.match(source, /toolboxReopenMode/);
});

test("workstation and productivity details use accessible inline disclosures", () => {
  assert.match(source, /function featureSettingsRow\(/);
  assert.match(source, /aria-expanded/);
  assert.match(source, /aria-controls/);
  assert.match(source, /t\("settings\.common\.details"\)/);
  assert.match(source, /expandedSettingDetails/);
  assert.doesNotMatch(source, /const clipboardSettings = section\("剪贴板"/);
  assert.doesNotMatch(source, /const terminalSettings = section\("快捷终端"/);
  assert.match(css, /\.feature-settings-card/);
  assert.match(css, /\.feature-settings-detail/);
  assert.match(css, /\.feature-settings-disclosure/);
});

test("file shelf settings persist a selectable default quick-share provider", () => {
  const source = readFileSync(new URL("../src/renderer/settings-app.js", import.meta.url), "utf8");
  const settingsSource = readFileSync(new URL("../src/shared/settings.cjs", import.meta.url), "utf8");
  const preloadSource = readFileSync(new URL("../src/preload/settings.js", import.meta.url), "utf8");
  assert.match(settingsSource, /shelfQuickShareProvider:\s*"AirDrop"/);
  assert.match(source, /t\("settings\.general\.shelf\.quickShare\.title"\)/);
  assert.match(source, /getShelfShareProviders/);
  assert.match(preloadSource, /getShelfShareProviders/);
});

test("the default General page offers a confirmed safe quit action", () => {
  assert.match(source, /function requestQuitApp\(\)/);
  assert.match(source, /window\.confirm\(t\("settings\.app\.quitConfirm"\)\)/);
  assert.match(source, /section\(t\("settings\.general\.app\.sectionTitle"\)/);
  assert.match(source, /button\(t\("settings\.general\.app\.quitAction"\), requestQuitApp, "danger"\)/);
  assert.doesNotMatch(source, /button\("退出应用", \(\) => api\.quitApp\(\), "danger"\)/);
});

test("about settings route the manual, feedback and community through stable website URLs", () => {
  assert.match(source, /settings\.about\.support\.sectionTitle/);
  assert.match(source, /https:\/\/workisland\.yanglaishe\.cn\/guide\//);
  assert.match(source, /settings\.about\.support\.guide\.title/);
  assert.match(source, /https:\/\/workisland\.yanglaishe\.cn\/#feedback/);
  assert.match(source, /https:\/\/workisland\.yanglaishe\.cn\/#community/);
  assert.match(source, /settings\.about\.support\.feedback\.title/);
  assert.match(source, /settings\.about\.support\.community\.title/);
});

test("settings use product images instead of letter placeholders", () => {
  assert.match(html, /class="brand-mark"[^>]+src="\.\.\/assets\/workisland-icon\.png"[^>]+draggable="false"/);
  assert.doesNotMatch(html, /class="brand-mark">O</);
  assert.match(source, /AGENT_ICON_URLS/);
  assert.match(source, /DEFAULT_AGENT_ICON_URL/);
  assert.match(source, /agent-icon-image/);
  assert.match(source, /icon\.draggable = false/);
  assert.match(source, /el\("img", "app-mark"\)/);
  assert.match(source, /appMark\.draggable = false/);
  assert.doesNotMatch(source, /el\("div", "app-mark", "O"\)/);
});

test("DeepSeek Harness distinguishes a written config from a verified connection", () => {
  assert.match(source, /VERIFY_ON_REAL_EVENT_AGENT_IDS/);
  assert.match(source, /settings\.agents\.status\.configured/);
  assert.match(source, /settings\.agents\.status\.connected/);
  assert.match(source, /report\?\.connectionState === "verified"/);
});

test("an open Agents page refreshes connection state after real Hook events", () => {
  assert.match(source, /AGENT_STATUS_REFRESH_INTERVAL_MS/);
  assert.match(source, /setInterval\([\s\S]*state\.activeTab === "agents"[\s\S]*refreshAgents/);
});

test("agents page does not advertise speculative custom Hook connections", () => {
  const preloadSource = readFileSync(new URL("../src/preload/settings.js", import.meta.url), "utf8");
  const ipcSource = readFileSync(new URL("../src/shared/ipc.cjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /接入我的智能体|DISCOVERY_PROMPT|customConnections/);
  assert.doesNotMatch(preloadSource, /CustomAgentConnection/);
  assert.doesNotMatch(ipcSource, /CUSTOM_AGENT_CONNECTION/);
});

test("DeepSeek Harness auto-connects instead of staying opt-in", () => {
  const settingsSource = readFileSync(new URL("../src/shared/settings.cjs", import.meta.url), "utf8");
  assert.match(settingsSource, /dsh:\s*true/);
});

test("current TraeCode Hooks are offered without advertising unsupported TraeWork or Trae CN", () => {
  const catalogSource = readFileSync(new URL("../src/shared/agent-catalog.cjs", import.meta.url), "utf8");
  const coordinatorSource = readFileSync(new URL("../src/main/app-coordinator.cjs", import.meta.url), "utf8");
  assert.match(catalogSource, /descriptor\("trae",\s*"TraeCode"/);
  assert.match(catalogSource, /启用“已配置的 Hooks”/);
  assert.match(catalogSource, /“本地自动运行”/);
  assert.doesNotMatch(catalogSource, /descriptor\("trae-cn",/);
  assert.doesNotMatch(catalogSource, /descriptor\("traework",/);
  assert.doesNotMatch(source, /traework:/);
  assert.match(source, /VERIFY_ON_REAL_EVENT_AGENT_IDS = new Set\(\["dsh", "trae", "qoder", "dumate", "kiro", "grok-build", "grok-bot", "alma"\]\)/);
  assert.match(coordinatorSource, /\["trae", new TraeHookManager\(\)\]/);
  assert.doesNotMatch(coordinatorSource, /\["traework", new TraeWorkHookManager\(\)\]/);
  assert.match(coordinatorSource, /manager\.uninstall\(\{ preserveVerification: true \}\)/);
  assert.match(coordinatorSource, /agentId === "trae"[\s\S]*health\?\.installed[\s\S]*preserving user approval/);
  assert.doesNotMatch(coordinatorSource, /UNSUPPORTED_HOOK_SOURCES/);
  const managerSource = readFileSync(new URL("../src/main/hooks-editors.cjs", import.meta.url), "utf8");
  assert.match(managerSource, /existing\?\.lastVerifiedAt[\s\S]*lastVerifiedEvent: existing\.lastVerifiedEvent/);
  assert.doesNotMatch(managerSource, /class TraeWorkHookManager/);
});
