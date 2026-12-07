/**
 * Pure island presentation helpers.
 *
 * These describe geometry and session-derived UI only. They do not talk to
 * agents, networks, or the window server, so the renderer and the main
 * process can share them and tests can run without a Mac.
 */

// 14-inch and 16-inch MacBook Pro with PROLED XDR (M5 Pro / M5 Max).
// Apple's tech specs list a Dynamic Island on these panels and a camera
// notch on every other current MacBook. External displays never have one.
export const SYSTEM_DYNAMIC_ISLAND_MODELS = Object.freeze([
  "Mac17,10",
  "Mac17,11",
  "Mac17,12",
  "Mac17,13"
]);

export const MINI_ISLAND_LIMIT = 3;
export const MENU_BAR_MARGIN_PX = 8;
export const ISLAND_OPEN_MS = 160;
export const ISLAND_CLOSE_MS = 140;
export const HOVER_OPEN_DELAY_MS = 80;
export const CLOSE_WINDOW_RESIZE_DELAY_MS = 180;
export const NOTIFICATION_HIGHLIGHT_MS = 1600;

export const FLOATING_WINDOW = Object.freeze({
  width: 740,
  height: 750,
  gap: 6
});

const ATTENTION_PHASES = new Set(["waitingForApproval", "waitingForAnswer"]);

function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function clampText(value, max) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function safeCardText(value, fallback = "") {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

export function screenHasSystemDynamicIsland(info) {
  if (!info || info.builtin !== true) return false;
  return SYSTEM_DYNAMIC_ISLAND_MODELS.includes(String(info.modelIdentifier || ""));
}

export function normalizeDisplayPresentations(value) {
  if (!value || typeof value !== "object") return {};
  const out = {};
  for (const [id, mode] of Object.entries(value)) {
    const key = String(id || "").trim();
    if (!key) continue;
    if (mode === "notch" || mode === "floating") out[key] = mode;
  }
  return out;
}

/**
 * docked (global edge dock) wins.
 * An explicit per-display choice wins next.
 * A system Dynamic Island with a measured housing wraps in notch mode.
 * Without a measured housing, the island floats below it so it cannot cover
 * an island whose size macOS did not report.
 */
export function resolveIslandPresentation(settings, displayId, screenInfo) {
  if (settings?.islandPlacement === "docked") return "docked";
  const choice = settings?.displayPresentations?.[String(displayId ?? "")];
  if (choice === "floating" || choice === "notch") return choice;
  if (screenInfo?.systemDynamicIsland) {
    return finite(screenInfo.notchWidth) > 0 && finite(screenInfo.notchHeight) > 0
      ? "notch"
      : "floating";
  }
  return "notch";
}

export function floatingClearance(screenInfo) {
  const gap = FLOATING_WINDOW.gap;
  const notch = finite(screenInfo?.notchHeight);
  const menu = finite(screenInfo?.menuBarHeight);
  if (screenInfo?.systemDynamicIsland) return (notch || menu || 32) + gap;
  if (screenInfo?.hasNotch) return (notch || 32) + gap;
  return (menu > 0 && menu < 40 ? menu : 24) + gap;
}

export function floatingWindowBounds(display, screenInfo) {
  const bounds = display?.bounds ?? { x: 0, y: 0, width: FLOATING_WINDOW.width, height: FLOATING_WINDOW.height };
  const clearance = floatingClearance(screenInfo);
  const width = Math.min(FLOATING_WINDOW.width, Math.max(1, Math.round(bounds.width)));
  const available = Math.max(1, Math.round(bounds.height - clearance));
  const height = Math.min(FLOATING_WINDOW.height, available);
  const x = Math.round(bounds.x + (bounds.width - width) / 2);
  const y = Math.round(bounds.y + clearance);
  return { x, y, width, height };
}

export function systemIslandScreenRect(display, screenInfo) {
  if (!screenInfo?.systemDynamicIsland) return null;
  const width = finite(screenInfo.notchWidth);
  const height = finite(screenInfo.notchHeight);
  if (width <= 0 || height <= 0) return null;
  const bounds = display?.bounds ?? { x: 0, y: 0, width: 0 };
  return {
    x: bounds.x + (bounds.width - width) / 2,
    y: bounds.y,
    width,
    height
  };
}

export function pointInRect(point, rect) {
  if (!point || !rect) return false;
  return point.x >= rect.x && point.x <= rect.x + rect.width
    && point.y >= rect.y && point.y <= rect.y + rect.height;
}

function roundedRectPath(left, top, right, bottom, radius) {
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  const r = Math.min(Math.max(0, radius), width / 2, height / 2);
  return [
    `M ${left + r},${top}`,
    `H ${right - r}`,
    `A ${r},${r} 0 0,1 ${right},${top + r}`,
    `V ${bottom - r}`,
    `A ${r},${r} 0 0,1 ${right - r},${bottom}`,
    `H ${left + r}`,
    `A ${r},${r} 0 0,1 ${left},${bottom - r}`,
    `V ${top + r}`,
    `A ${r},${r} 0 0,1 ${left + r},${top}`,
    "Z"
  ].join(" ");
}

/** Punch the system island out of an existing CSS path() so the housing stays visible. */
export function withSystemIslandHole(clipPath, hole) {
  const width = finite(hole?.width);
  const height = finite(hole?.height);
  const windowWidth = finite(hole?.windowWidth);
  if (!(width > 0) || !(height > 0) || !(windowWidth > 0)) return clipPath;
  const match = /^path\('([\s\S]*)'\)$/.exec(String(clipPath || ""));
  if (!match) return clipPath;
  const left = (windowWidth - Math.min(width, windowWidth)) / 2;
  const holePath = roundedRectPath(
    left,
    0,
    left + Math.min(width, windowWidth),
    height,
    finite(hole.radius) > 0 ? hole.radius : height / 2
  );
  return `path(evenodd, '${match[1]} ${holePath}')`;
}

export function openIslandBodyWidth(panelWidth, maxBodyWidth) {
  return Math.max(0, Math.min(finite(panelWidth), finite(maxBodyWidth)) - MENU_BAR_MARGIN_PX * 2);
}

function miniLabel(info) {
  return clampText(info?.taskDescription || info?.title || info?.agentType || info?.agentId, 22) || "Subagent";
}

function miniDetail(info) {
  const tool = String(info?.lastToolActivity || "").trim();
  if (!tool) return "";
  if (/^prompt:/i.test(tool) || /^processing prompt/i.test(tool) || /^thinking\.{0,3}$/i.test(tool)) return "";
  return clampText(tool, 28);
}

export function collectSubagentMiniIslands(sessions, limit = MINI_ISLAND_LIMIT) {
  const items = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    const subs = Array.isArray(session?.activeSubagents) ? session.activeSubagents : [];
    for (const sub of subs) {
      if (!sub?.agentId) continue;
      items.push({
        id: String(sub.agentId),
        parentSessionId: session.id,
        tool: session.tool || "",
        label: miniLabel(sub),
        detail: miniDetail(sub),
        startedAt: finite(sub.startedAt)
      });
    }
  }
  items.sort((a, b) => b.startedAt - a.startedAt || String(a.id).localeCompare(String(b.id)));
  const cap = Math.max(0, limit);
  const shown = items.slice(0, cap).map((item, index) => ({
    ...item,
    side: index % 2 === 0 ? "left" : "right"
  }));
  return { islands: shown, overflow: Math.max(0, items.length - shown.length) };
}

export function placeMiniIslands(islands, { pillLeft, pillWidth, windowWidth, pillHeight }) {
  const gap = 8;
  const width = 118;
  const height = Math.max(22, Math.min(28, Math.round((finite(pillHeight) || 32) * 0.78)));
  const top = Math.max(0, ((finite(pillHeight) || 32) - height) / 2);
  const leftEdge = finite(pillLeft);
  const pill = finite(pillWidth);
  const win = finite(windowWidth);
  const placed = [];
  const left = (islands || []).filter((item) => item.side === "left");
  const right = (islands || []).filter((item) => item.side === "right");
  left.forEach((item, index) => {
    const x = leftEdge - gap - width - index * (width + gap);
    if (x >= 4) placed.push({ ...item, x, y: top, width, height });
  });
  right.forEach((item, index) => {
    const x = leftEdge + pill + gap + index * (width + gap);
    if (x + width <= win - 4) placed.push({ ...item, x, y: top, width, height });
  });
  return placed;
}

/**
 * Short text for the two wings. Copy comes from the existing pill strings
 * (attention / completed). This does not add an approval action.
 */
export function sideNoticeFromSessions(sessions) {
  const list = Array.isArray(sessions) ? sessions : [];
  const attention = list.find((session) => ATTENTION_PHASES.has(session?.phase));
  if (attention) {
    return {
      sessionId: attention.id,
      kind: "attention",
      left: clampText(attention.title || attention.tool || "", 28),
      rightKey: "island.pill.attention"
    };
  }
  const completed = list.filter((session) =>
    session?.phase === "completed" && !session.isPullColdCompleteSession && !session.completionDismissed
  );
  if (completed.length === 0) return null;
  return {
    sessionId: completed[0].id,
    kind: "completed",
    left: clampText(completed[0].title || completed[0].tool || "", 28),
    rightKey: "island.pill.completed",
    rightCount: completed.length
  };
}

export function sideNoticeSlots(notchWidth, pillWidth) {
  const halfNotch = Math.max(0, finite(notchWidth)) / 2;
  const halfPill = Math.max(0, finite(pillWidth)) / 2;
  const gap = 8;
  const maxWidth = Math.max(0, halfPill - halfNotch - gap - 4);
  return {
    maxWidth,
    left: { right: `calc(50% + ${halfNotch + gap}px)`, maxWidth },
    right: { left: `calc(50% + ${halfNotch + gap}px)`, maxWidth }
  };
}

export function createHighlightState() {
  return { sessionId: null, armed: false };
}

export function armNotificationHighlight(state, { reason, sessionId } = {}) {
  const current = state || createHighlightState();
  if (reason !== "notification" || !sessionId) return current;
  return { sessionId: String(sessionId), armed: true };
}

export function takeHighlightOnOpen(state, opening) {
  const current = state || createHighlightState();
  if (!opening || !current.armed || !current.sessionId) {
    return { state: current, sessionId: null };
  }
  return { state: { sessionId: current.sessionId, armed: false }, sessionId: current.sessionId };
}
