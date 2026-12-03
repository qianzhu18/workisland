import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const {
  bundledDshLauncherFromExecutable,
  desktopInstallAction
} = require("../src/main/dsh-desktop.cjs");

test("the bundled dsh launcher sits next to the DeepSeek Harness executable", () => {
  assert.equal(
    bundledDshLauncherFromExecutable("/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness"),
    "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
  );
  assert.equal(bundledDshLauncherFromExecutable("/usr/local/bin/dsh"), "");
});

test("a running Electron desktop profile waits, and a quit app uses bundled dsh", () => {
  assert.equal(desktopInstallAction({ profileName: "web", electronRunning: false, launcherPath: "" }), "pnpm");
  assert.equal(desktopInstallAction({
    profileName: "desktop",
    electronRunning: true,
    launcherPath: "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
  }), "wait");
  assert.equal(desktopInstallAction({
    profileName: "desktop",
    electronRunning: false,
    launcherPath: "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
  }), "bundled-dsh");
  assert.equal(desktopInstallAction({ profileName: "desktop", electronRunning: false, launcherPath: "" }), "pnpm");
});
