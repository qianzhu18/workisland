"use strict";

const path = require("node:path");

// DeepSeek Harness.app owns the reserved `desktop` profile. npm dsh and a
// system pnpm add cannot mutate it; the app's bundled launcher can, and only
// after the Electron process has fully quit.
const LAUNCHER_TAIL = ["Contents", "Resources", "runtime", "cli", "bin", "dsh"];
const DESKTOP_QUIT_MESSAGE = "DeepSeek Harness 桌面版正在运行。请完全退出应用后再连接，WorkIsland 会用应用自带的 dsh 写入保留的 desktop profile";

function bundledDshLauncherFromExecutable(executablePath) {
  if (typeof executablePath !== "string" || !executablePath.includes("DeepSeek Harness.app")) return "";
  const normalized = executablePath.replaceAll("\\", "/");
  const marker = "/Contents/MacOS/DeepSeek Harness";
  const index = normalized.lastIndexOf(marker);
  if (index < 0) return "";
  // The executable path is a macOS app path. path.join on Windows would turn
  // the leading slash into a drive-relative backslash path.
  return path.posix.join(normalized.slice(0, index), ...LAUNCHER_TAIL);
}

function bundledDshLauncherCandidates(homeDir) {
  return [
    path.join("/Applications", "DeepSeek Harness.app", ...LAUNCHER_TAIL),
    path.join(homeDir || "", "Applications", "DeepSeek Harness.app", ...LAUNCHER_TAIL)
  ];
}

function isElectronDesktopProfile(profile) {
  return profile?.name === "desktop" && typeof profile.appPath === "string" && profile.appPath.includes("DeepSeek Harness.app");
}

// `pnpm` remains correct for ordinary CLI profiles, including a `desktop`
// profile that is not the Electron app. The reserved desktop profile waits
// while the app holds it, then uses the bundled launcher.
function desktopInstallAction({ profileName, electronRunning, launcherPath } = {}) {
  if (profileName !== "desktop") return "pnpm";
  if (electronRunning) return "wait";
  if (launcherPath) return "bundled-dsh";
  return "pnpm";
}

module.exports = {
  DESKTOP_QUIT_MESSAGE,
  bundledDshLauncherFromExecutable,
  bundledDshLauncherCandidates,
  desktopInstallAction,
  isElectronDesktopProfile
};
