import assert from "node:assert/strict";
import test from "node:test";

import {
  MENU_BAR_MARGIN_PX,
  armNotificationHighlight,
  collectSubagentMiniIslands,
  createHighlightState,
  floatingWindowBounds,
  normalizeDisplayPresentations,
  openIslandBodyWidth,
  placeMiniIslands,
  pointInRect,
  resolveIslandPresentation,
  screenHasSystemDynamicIsland,
  sideNoticeFromSessions,
  sideNoticeSlots,
  systemIslandScreenRect,
  takeHighlightOnOpen,
  withSystemIslandHole
} from "../src/shared/island-surface.mjs";

const display = { bounds: { x: 100, y: 20, width: 1512, height: 982 } };

test("only the PROLED XDR built-in panels are treated as a system Dynamic Island", () => {
  assert.equal(screenHasSystemDynamicIsland({ builtin: true, modelIdentifier: "Mac17,11" }), true);
  assert.equal(screenHasSystemDynamicIsland({ builtin: true, modelIdentifier: "Mac17,10" }), true);
  assert.equal(screenHasSystemDynamicIsland({ builtin: false, modelIdentifier: "Mac17,11" }), false);
  assert.equal(screenHasSystemDynamicIsland({ builtin: true, modelIdentifier: "Mac16,7" }), false);
  assert.equal(screenHasSystemDynamicIsland({ modelIdentifier: "Mac17,13" }), false);
});

test("each display can be a notch or a floating island, and a global dock still wins", () => {
  const island = { systemDynamicIsland: true, notchWidth: 180, notchHeight: 36, builtin: true };
  assert.equal(resolveIslandPresentation({ islandPlacement: "docked", displayPresentations: { 1: "notch" } }, "1", island), "docked");
  assert.equal(resolveIslandPresentation({ displayPresentations: { 2: "floating" } }, "2", island), "floating");
  assert.equal(resolveIslandPresentation({ displayPresentations: { 2: "notch" } }, "2", island), "notch");
  assert.equal(resolveIslandPresentation({}, "2", island), "notch");
  assert.equal(resolveIslandPresentation({}, "2", { systemDynamicIsland: true, notchWidth: 0, notchHeight: 0 }), "floating");
  assert.equal(resolveIslandPresentation({}, "2", { hasNotch: true, notchWidth: 200, notchHeight: 32 }), "notch");
  assert.deepEqual(normalizeDisplayPresentations({ 4: "floating", 5: "nope", "": "notch" }), { 4: "floating" });
});

test("a floating island sits below the menu bar or system island and stays on integer bounds", () => {
  const classic = floatingWindowBounds(display, { hasNotch: false, menuBarHeight: 24 });
  assert.equal(classic.y, 20 + 24 + 6);
  assert.equal(classic.x, 100 + Math.round((1512 - 740) / 2));
  const island = floatingWindowBounds(display, { systemDynamicIsland: true, notchHeight: 37.5, notchWidth: 160 });
  assert.equal(island.y, 20 + Math.round(37.5) + 6);
  for (const bounds of [classic, island]) {
    for (const key of ["x", "y", "width", "height"]) {
      assert.equal(Number.isInteger(bounds[key]), true);
    }
  }
});

test("the system island rect is centered on the built-in display and clicks inside it are recognizable", () => {
  const rect = systemIslandScreenRect(display, { systemDynamicIsland: true, notchWidth: 160, notchHeight: 36 });
  assert.equal(rect.x, 100 + (1512 - 160) / 2);
  assert.equal(rect.y, 20);
  assert.equal(pointInRect({ x: rect.x + 10, y: rect.y + 4 }, rect), true);
  assert.equal(pointInRect({ x: rect.x - 8, y: rect.y + 4 }, rect), false);
  assert.equal(systemIslandScreenRect(display, { systemDynamicIsland: false, notchWidth: 200, notchHeight: 32 }), null);
});

test("wrapping keeps the outer clip and cuts the system island out with even-odd", () => {
  const outer = "path('M 0,0 H 100 Z')";
  const wrapped = withSystemIslandHole(outer, { windowWidth: 200, width: 40, height: 20, radius: 10 });
  assert.match(wrapped, /^path\(evenodd, '/);
  assert.match(wrapped, /M 0,0 H 100 Z/);
  assert.match(wrapped, /M 90,0/);
  assert.equal(withSystemIslandHole(outer, { windowWidth: 200, width: 0, height: 20 }), outer);
});

test("the open island keeps a menu-bar margin inside the window", () => {
  assert.equal(MENU_BAR_MARGIN_PX, 8);
  assert.equal(openIslandBodyWidth(680, 720), 680 - 16);
  assert.equal(openIslandBodyWidth(740, 700), 700 - 16);
});

test("running subagents become at most three mini islands beside the parent", () => {
  const sessions = [{
    id: "parent",
    tool: "claude",
    activeSubagents: [
      { agentId: "a", taskDescription: "read the tests", startedAt: 1 },
      { agentId: "b", agentType: "explore", lastToolActivity: "thinking", startedAt: 3 },
      { agentId: "c", title: "write the patch", lastToolActivity: "Edit src/main/windows.cjs", startedAt: 2 },
      { agentId: "d", taskDescription: "fourth", startedAt: 4 }
    ]
  }, { id: "idle", activeSubagents: [] }];
  const { islands, overflow } = collectSubagentMiniIslands(sessions);
  assert.equal(overflow, 1);
  assert.deepEqual(islands.map((item) => item.id), ["d", "b", "c"]);
  assert.deepEqual(islands.map((item) => item.side), ["left", "right", "left"]);
  assert.equal(islands[1].detail, "");
  assert.equal(islands[2].detail, "Edit src/main/windows.cjs");
  const placed = placeMiniIslands(islands, { pillLeft: 300, pillWidth: 140, windowWidth: 740, pillHeight: 32 });
  assert.equal(placed.length, 3);
  assert.ok(placed.every((item) => item.x >= 4 && item.x + item.width <= 736));
});

test("side notices use the existing attention and completion copy and skip cold completions", () => {
  assert.equal(sideNoticeFromSessions([]), null);
  const attention = sideNoticeFromSessions([
    { id: "done", phase: "completed", title: "finished", completionDismissed: false },
    { id: "ask", phase: "waitingForAnswer", title: "Claude" }
  ]);
  assert.equal(attention.kind, "attention");
  assert.equal(attention.rightKey, "island.pill.attention");
  assert.equal(attention.sessionId, "ask");
  const cold = sideNoticeFromSessions([
    { id: "cold", phase: "completed", isPullColdCompleteSession: true, title: "old" },
    { id: "gone", phase: "completed", completionDismissed: true, title: "gone" }
  ]);
  assert.equal(cold, null);
  const done = sideNoticeFromSessions([
    { id: "one", phase: "completed", title: "ship it" },
    { id: "two", phase: "completed", title: "also" }
  ]);
  assert.equal(done.rightKey, "island.pill.completed");
  assert.equal(done.rightCount, 2);
  const slots = sideNoticeSlots(180, 360);
  assert.ok(slots.maxWidth > 0);
  assert.match(slots.left.right, /50%/);
  assert.match(slots.right.left, /50%/);
});

test("a notification arms one highlight and the next open consumes it", () => {
  let state = createHighlightState();
  state = armNotificationHighlight(state, { reason: "click", sessionId: "a" });
  assert.equal(state.armed, false);
  state = armNotificationHighlight(state, { reason: "notification", sessionId: "agent-1" });
  const first = takeHighlightOnOpen(state, false);
  assert.equal(first.sessionId, null);
  const opened = takeHighlightOnOpen(state, true);
  assert.equal(opened.sessionId, "agent-1");
  const again = takeHighlightOnOpen(opened.state, true);
  assert.equal(again.sessionId, null);
});
