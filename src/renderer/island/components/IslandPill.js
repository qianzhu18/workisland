import { R as React } from "../../vendor/react-runtime.js";
import { t } from "../../shared/i18n.js";
import { s as sanitizeAgentDisplayText } from "../../shared/formatters.js";
import { d as defaultIcon, b as approvalIcon, c as completeIcon, r as runningIcon } from "./IslandPanel.js";
import { SystemIcon, useSystemActivity } from "./SystemStatus.js";
import { systemPillLayout } from "./system-notice-layout.mjs";
import { getNotchMediaLayout } from "./workstation-model.mjs";
import { sideNoticeSlots } from "../../../shared/island-surface.mjs";
function requiresAttention(phase) {
  return phase === "waitingForApproval" || phase === "waitingForAnswer";
}
const DEFAULT_NOTCH_INFO = {
  hasNotch: false,
  screenWidth: 0,
  screenHeight: 0,
  screenOriginX: 0,
  screenOriginY: 0,
  scaleFactor: 1,
  notchHeight: 0,
  notchWidth: 0,
  menuBarHeight: 0
};
const STATUS_ICONS = {
  idle: defaultIcon,
  running: runningIcon,
  waitingForApproval: approvalIcon,
  completed: completeIcon
};
function dominantPhase(sessions) {
  for (const phase of ["waitingForApproval", "waitingForAnswer", "running", "completed"]) {
    if (sessions.some((s) => s.phase === phase && !s.isPullColdCompleteSession)) return phase;
  }
  return null;
}
function getLatestActivity(sessions) {
  const runningSessions = sessions.filter((s) => s.phase === "running").sort((a, b) => b.updatedAt - a.updatedAt);
  if (runningSessions.length === 0) return "";
  const latest = runningSessions[0];
  const prompt = sanitizeAgentDisplayText(latest.latestUserPrompt || "");
  if (prompt) return t("island.pill.you", { prompt });
  return sanitizeAgentDisplayText(latest.currentActivity || "");
}
function derivePillDisplay(sessions, visibleCount, hasNotch, media, performanceAlert) {
  const phase = dominantPhase(sessions);
  let status = "idle";
  let icon = STATUS_ICONS.idle;
  let label = null;
  if (visibleCount === 0) ;
  else if (phase === "waitingForApproval" || phase === "waitingForAnswer") {
    status = "waitingForApproval";
    icon = STATUS_ICONS.waitingForApproval;
    label = /* @__PURE__ */ React.createElement("span", { className: "pill-label-attention" }, t("island.pill.attention"));
  } else if (phase === "completed") {
    const completedCount = sessions.filter((s) => s.phase === "completed" && !s.isPullColdCompleteSession).length;
    status = "completed";
    icon = STATUS_ICONS.completed;
    label = /* @__PURE__ */ React.createElement("span", { className: "pill-label-completed" }, t("island.pill.completed", { count: completedCount }));
  } else if (phase === "running") {
    status = "running";
    icon = STATUS_ICONS.running;
    const activity = getLatestActivity(sessions);
    label = activity || t("island.pill.inProgress");
  }
  if (visibleCount === 0 && performanceAlert) {
    status = "performance";
    label = performanceAlert;
  } else if (visibleCount === 0 && media?.active && media?.title) {
    status = media.playing ? "media-playing" : "media-paused";
    icon = media.artworkDataUrl || STATUS_ICONS.idle;
    label = media.title;
  }
  if (hasNotch) {
    label = null;
  } else if (visibleCount === 0) {
    label = "WorkIsland";
  }
  return { status, icon, label };
}
function IslandPill({ sessions, visibleCount, hasNotch, notchWidth = 0, pillWidth = 0, sideNotice = null, useNotchMedia = false, onClick, media, performanceAlert, systemStatus }) {
  const activity = useSystemActivity(systemStatus, visibleCount > 0);
  const display = derivePillDisplay(sessions, visibleCount, hasNotch, media, performanceAlert);
  const { status, icon, label } = activity ? { status: "system", icon: defaultIcon, label: t(activity.key, activity) } : display;
  const isIdle = status === "idle";
  const notchMedia = useNotchMedia && (status === "media-playing" || status === "media-paused");
  const notchSystem = hasNotch && !!activity;
  const wings = systemPillLayout(notchWidth);
  const layout = notchSystem ? { artworkLeft: wings.iconLeft, indicatorLeft: wings.indicatorLeft } : notchMedia ? getNotchMediaLayout(notchWidth) : null;
  const slots = sideNotice ? sideNoticeSlots(hasNotch ? notchWidth : 0, pillWidth) : null;
  const showSides = !!(sideNotice && slots && slots.maxWidth >= 24);
  return /* @__PURE__ */ React.createElement("div", { className: `pill pill-${status}${notchMedia ? " pill-notch-media" : ""}${notchSystem ? " pill-notch-system" : ""}`, onClick }, /* @__PURE__ */ React.createElement("div", { className: "pill-left", style: layout ? { left: `calc(50% + ${layout.artworkLeft}px)` } : void 0 }, /* @__PURE__ */ activity ? React.createElement(SystemIcon, { kind: activity.icon || activity.kind, className: "pill-system-icon" }) : React.createElement("img", { key: notchMedia ? `${media?.appBundleId}:${media?.title}` : "status-icon", className: "pill-icon-img", src: icon, alt: "", draggable: false })), !notchSystem && !showSides && label && /* @__PURE__ */ React.createElement("div", { className: `pill-label${isIdle ? " pill-label-idle" : ""}` }, label), showSides && /* @__PURE__ */ React.createElement("span", { className: "pill-side-notice is-left", style: slots.left }, sideNotice.left), showSides && /* @__PURE__ */ React.createElement("span", { className: "pill-side-notice is-right", style: slots.right }, sideNotice.right), /* @__PURE__ */ React.createElement("div", { className: "pill-right", style: layout ? { left: `calc(50% + ${layout.indicatorLeft}px)` } : void 0 }, notchSystem ? React.createElement("span", { className: "system-pill-indicator", title: label }, activity.kind === "capture" ? React.createElement("span", { className: "system-capture-dot" }) : activity.kind === "downloads" ? String(activity.count) : React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.7, "aria-hidden": true }, React.createElement("path", { d: "m3 8 3 3 7-7" }))) : notchMedia ? /* @__PURE__ */ React.createElement("div", { className: "media-wave", "aria-label": t(media?.playing ? "media.playing" : "media.paused") }, [0, 1, 2, 3].map((index) => /* @__PURE__ */ React.createElement("i", { className: "media-wave-bar", key: index }))) : visibleCount > 0 && /* @__PURE__ */ React.createElement("div", { className: "pill-count" }, visibleCount)));
}
function buildNotchPath(left, right, bottom, topRadius, bottomRadius, topInset = 0) {
  const width = right - left;
  const tR = Math.min(topRadius, width / 4, bottom / 4);
  const bR = Math.min(bottomRadius, width / 4, bottom / 2);
  const top = -topInset;
  return [
    `M ${left},${top}`,
    `H ${right}`,
    `A ${tR},${tR} 0 0,0 ${right - tR},${top + tR}`,
    `V ${bottom - bR}`,
    `A ${bR},${bR} 0 0,1 ${right - tR - bR},${bottom}`,
    `H ${left + tR + bR}`,
    `A ${bR},${bR} 0 0,1 ${left + tR},${bottom - bR}`,
    `V ${top + tR}`,
    `A ${tR},${tR} 0 0,0 ${left},${top}`,
    "Z"
  ].join(" ");
}
function getIslandClipShape({
  bodyWidth,
  bottom,
  bottomRadius,
  topInset = 0,
  topRadius,
  windowWidth
}) {
  const outerWidth = Math.min(bodyWidth + 2 * Math.min(topRadius, bottomRadius), windowWidth);
  const left = Math.max(0, (windowWidth - outerWidth) / 2);
  const right = windowWidth - left;
  return {
    clipPath: `path('${buildNotchPath(left, right, bottom, topRadius, bottomRadius, topInset)}')`,
    left,
    outerWidth,
    right
  };
}
function getIslandMaxBodyWidth({
  bottomRadius,
  topRadius,
  windowWidth
}) {
  return Math.max(0, windowWidth - 2 * Math.min(topRadius, bottomRadius));
}
export {
  DEFAULT_NOTCH_INFO as D,
  IslandPill as I,
  getIslandMaxBodyWidth as a,
  dominantPhase as d,
  getIslandClipShape as g,
  requiresAttention as r
};
