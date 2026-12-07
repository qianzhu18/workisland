import { initializeI18n, onLocaleChange, t } from "../shared/i18n.js";
import { I as ISLAND_PANEL_MAX_HEIGHT_DEFAULT_PX, D as DEFAULT_SETTINGS, c as clampPanelMaxHeightPx, l as loadPluginAgentMeta } from "../shared/settings.js";
import { r as reactExports, R as React, a as ReactDOM } from "../vendor/react-runtime.js";
import { D as DEFAULT_NOTCH_INFO, r as requiresAttention, d as dominantPhase, I as IslandPill, g as getIslandClipShape, a as getIslandMaxBodyWidth } from "./components/IslandPill.js";
import { c as create } from "../vendor/store.js";
import { I as IslandPanel, setIslandStatusAssets as setIslandPanelStatusAssets } from "./components/IslandPanel.js";
import { enabledToolboxModules, resolveToolboxReopenModule } from "./components/productivity-toolbox-model.mjs";
import { systemNoticeLayout } from "./components/system-notice-layout.mjs";
import { systemNotice, shouldPresentSystemNotice } from "./components/system-status-model.mjs";
import { isVisibleInIsland } from "./session-model.mjs";
import { resolveFocusLossPresentation, shouldCollapseOnFocusLoss } from "./focus-policy.mjs";
import { u as useIslandDock, D as DockStatusDot } from "./dock/use-island-dock.js";
import { applyIslandAppearance } from "./theme.mjs";
import { shouldDeferAgentSurface } from "./components/terminal-notification-policy.mjs";
import {
  CLOSE_WINDOW_RESIZE_DELAY_MS as SURFACE_CLOSE_RESIZE_MS,
  HOVER_OPEN_DELAY_MS as SURFACE_HOVER_OPEN_MS,
  NOTIFICATION_HIGHLIGHT_MS,
  armNotificationHighlight,
  collectSubagentMiniIslands,
  createHighlightState,
  openIslandBodyWidth,
  placeMiniIslands,
  sideNoticeFromSessions,
  takeHighlightOnOpen,
  withSystemIslandHole
} from "../../shared/island-surface.mjs";
const useSessionStore = create((set) => ({
  sessions: [],
  terminalReveal: null,
  terminalDrag: null,
  setTerminalReveal: terminalReveal => set({ terminalReveal }),
  setTerminalDrag: terminalDrag => set({ terminalDrag }),
  notchInfo: window.islandBridge?.__initialNotchInfo ?? DEFAULT_NOTCH_INFO,
  surface: null,
  openReason: null,
  notificationAutoDismiss: false,
  atollPanelMode: false,
  setAtollPanelMode: atollPanelMode => set({atollPanelMode}),
  agentQuotas: {},
  onboardingExpand: false,
  hasUpdate: false,
  updateState: null,
  toggleExpandTick: 0,
  collapseTick: 0,
  switchSessionTick: 0,
  switchSessionDirection: "down",
  confirmSessionTick: 0,
  setSessions: (sessions) => set({ sessions }),
  setNotchInfo: (notchInfo) => set({ notchInfo }),
  presentSurface: (surface, openReason, notificationAutoDismiss = false) => set({ surface, openReason, notificationAutoDismiss }),
  clearSurface: () => set({ surface: null, openReason: null, notificationAutoDismiss: false }),
  setAgentQuotas: (agentQuotas) => set({ agentQuotas }),
  setOnboardingExpand: (onboardingExpand) => set({ onboardingExpand }),
  setHasUpdate: (hasUpdate) => set({ hasUpdate }),
  setUpdateState: (updateState) => set({ updateState }),
  requestToggleExpand: () => set((state) => ({ toggleExpandTick: state.toggleExpandTick + 1 })),
  requestCollapse: () => set((state) => ({ collapseTick: state.collapseTick + 1 })),
  requestSwitchSession: (direction) => set((state) => ({ switchSessionTick: state.switchSessionTick + 1, switchSessionDirection: direction })),
  requestConfirmSession: () => set((state) => ({ confirmSessionTick: state.confirmSessionTick + 1 }))
}));
function useIslandState() {
  const { setSessions, setNotchInfo, presentSurface, setAgentQuotas, setHasUpdate, setUpdateState } = useSessionStore();
  reactExports.useEffect(() => {
    const bridge = window.islandBridge;
    if (!bridge) {
      console.error("[useIslandState] islandBridge is not defined — preload may have failed");
      return;
    }
    const offTerminalReveal = bridge.onTerminalReveal?.(request => useSessionStore.getState().setTerminalReveal(request));
    const offTerminalDrag = bridge.onTerminalDragState?.(state => useSessionStore.getState().setTerminalDrag(state));
    bridge.onNotchInfo((info) => {
      setNotchInfo(info);
    });
    bridge.onSessionUpdate((sessions) => {
      setSessions(sessions);
    });
    bridge.onPresentSurface(({ surface, reason, autoDismiss }) => {
      // Read the committed page at event time, including the manager and
      // unfocused terminal controls. Session updates still arrive normally.
      if (shouldDeferAgentSurface({ surface, reason }, isTerminalPageVisible())) return;
      presentSurface(surface, reason, autoDismiss);
    });
    const offAtollPanel=bridge.onAtollPanelMode?.(enabled=>useSessionStore.getState().setAtollPanelMode(enabled));
    bridge.onQuotaUpdate((quotas) => setAgentQuotas(quotas));
    const offUpdate = bridge.onUpdateAvailable?.(() => setHasUpdate(true));
    // hasUpdate 由主进程从缓存 release 推导；启动拉取与状态推送都能恢复升级
    // 箭头，不再依赖一次可能被 24h 去重跳过的真检测（issue #98）。
    const applyUpdateState = (state) => {
      if (!state || typeof state !== "object") return;
      setUpdateState(state);
      if (state.hasUpdate) setHasUpdate(true);
    };
    const offUpdateState = bridge.onUpdateState?.(applyUpdateState);
    void bridge.getUpdateState?.().then(applyUpdateState).catch(() => {});
    void bridge.getQuotaMap().then((quotas) => {
      if (quotas && Object.keys(quotas).length > 0) setAgentQuotas(quotas);
    });
    bridge.onOnboardingExpand(() => {
      useSessionStore.getState().setOnboardingExpand(true);
    });
    bridge.onToggleExpand?.(() => {
      useSessionStore.getState().requestToggleExpand();
    });
    bridge.onCollapse?.(() => {
      useSessionStore.getState().requestCollapse();
    });
    bridge.onWindowBlur?.(() => {
      window.dispatchEvent(new Event("workisland-window-blur"));
    });
    bridge.onSwitchSession?.((direction) => {
      useSessionStore.getState().requestSwitchSession(direction);
    });
    bridge.onConfirmSession?.(() => {
      useSessionStore.getState().requestConfirmSession();
    });
    return () => {
      offAtollPanel?.();
      offTerminalReveal?.(); offTerminalDrag?.();
      offUpdate?.();
      offUpdateState?.();
    };
  }, []);
}
function useIslandAnimation() {
  const [notchStatus, setNotchStatus] = reactExports.useState("closed");
  const [transitionClass, setTransitionClass] = reactExports.useState("");
  const [isPopping, setIsPopping] = reactExports.useState(false);
  const popTimer = reactExports.useRef(null);
  const open = reactExports.useCallback(() => {
    setTransitionClass("is-opening");
    setNotchStatus("opened");
  }, []);
  const close = reactExports.useCallback(() => {
    setTransitionClass("is-closing");
    setNotchStatus("closed");
  }, []);
  const pop = reactExports.useCallback(() => {
    if (notchStatus === "opened") return;
    setIsPopping(true);
    if (popTimer.current) clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setIsPopping(false), 300);
  }, [notchStatus]);
  return { notchStatus, transitionClass, isPopping, open, close, pop };
}
const WINDOW_W = 740;
const WINDOW_H = 750;
const HOVER_OPEN_DELAY_MS = SURFACE_HOVER_OPEN_MS;
const MOUSE_LEAVE_CLOSE_DELAY_MS = 300;
const CLOSE_WINDOW_RESIZE_DELAY_MS = SURFACE_CLOSE_RESIZE_MS;
const OPEN_WINDOW_SHADOW_MARGIN_PX = 32;
function isTerminalPageVisible() {
  return Boolean(document.querySelector('.terminal-panel[data-terminal-viewing="true"]'));
}
function isToolboxInteractionFocused() {
  if (document.documentElement.hasAttribute('data-terminal-dragging')) return true;
  if (document.querySelector('.terminal-native-host[data-native-visible="true"]')) return true;
  if (document.documentElement.hasAttribute('data-toolbar-dragging') || document.querySelector('.toolbar-overflow')) return true;
  return Boolean(document.activeElement?.closest?.(".toolbox-panel input, .toolbox-panel textarea, .terminal-host"));
}
class IslandRenderGuard extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error("[island] card render failed", error);
  }
  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }
  render() {
    if (this.state.error) return this.props.fallback ?? null;
    return this.props.children;
  }
}
function IslandApp() {
  useIslandState();
  const {
    sessions,
    notchInfo,
    surface,
    openReason,
    notificationAutoDismiss,
    atollPanelMode,
    clearSurface,
    presentSurface,
    agentQuotas,
    hasUpdate,
    updateState
  } = useSessionStore();
  const terminalReveal = useSessionStore(s => s.terminalReveal);
  const terminalDrag = useSessionStore(s => s.terminalDrag);
  const onboardingExpand = useSessionStore((s) => s.onboardingExpand);
  const setOnboardingExpand = useSessionStore((s) => s.setOnboardingExpand);
  const toggleExpandTick = useSessionStore((s) => s.toggleExpandTick);
  const collapseTick = useSessionStore((s) => s.collapseTick);
  const switchSessionTick = useSessionStore((s) => s.switchSessionTick);
  const switchSessionDirection = useSessionStore((s) => s.switchSessionDirection);
  const { notchStatus, transitionClass, isPopping, open, close, pop } = useIslandAnimation();
  const highlightRef = reactExports.useRef(createHighlightState());
  const highlightWasOpen = reactExports.useRef(false);
  const [highlightSessionId, setHighlightSessionId] = reactExports.useState(null);
  const panelLayerRef = reactExports.useRef(null);
  const [panelHeight, setPanelHeight] = reactExports.useState(300);
  const [mounted, setMounted] = reactExports.useState(false);
  const autoCollapseTimer = reactExports.useRef(null);
  const attentionNotifTimer = reactExports.useRef(null);
  const hoverOpenTimer = reactExports.useRef(null);
  const mouseLeaveCloseTimer = reactExports.useRef(
    null
  );
  const warmupCloseTimerRef = reactExports.useRef(
    null
  );
  const resizeWindowTimerRef = reactExports.useRef(
    null
  );
  const collapsePanelToPillTimerRef = reactExports.useRef(
    null
  );
  const isFollowUpActiveRef = reactExports.useRef(false);
  // 当前展开的是哪个工作台模块；用于在鼠标离开时判断是否仍停留于常驻工具面板
  // （文件架/剪贴板/终端），避免误触发的 mouseleave 把面板收起后造成点击穿透死锁。
  const activeModuleRef = reactExports.useRef("agent");
  const terminalFullRef = reactExports.useRef(false);
  const pendingFollowUpDismissRef = reactExports.useRef(false);
  const focusLossHandledRef = reactExports.useRef(false);
  const handleFollowUpChange = reactExports.useCallback((active) => {
    isFollowUpActiveRef.current = active;
    if (active && autoCollapseTimer.current) {
      clearTimeout(autoCollapseTimer.current);
      autoCollapseTimer.current = null;
    }
  }, []);
  const [panelMaxHeightPx, setPanelMaxHeightPx] = reactExports.useState(ISLAND_PANEL_MAX_HEIGHT_DEFAULT_PX);
  const [pillFirstRow, setPillFirstRow] = reactExports.useState(DEFAULT_SETTINGS.pillFirstRow);
  const [hoverToOpen, setHoverToOpen] = reactExports.useState(DEFAULT_SETTINGS.hoverToOpen);
  const [autoCollapseOnMouseLeave, setAutoCollapseOnMouseLeave] = reactExports.useState(DEFAULT_SETTINGS.autoCollapseOnMouseLeave);
  const [showUsageQuota, setShowUsageQuota] = reactExports.useState(DEFAULT_SETTINGS.showUsageQuota);
  const [mediaEnabled, setMediaEnabled] = reactExports.useState(DEFAULT_SETTINGS.mediaEnabled);
  const [mediaTrackChangeNotifications, setMediaTrackChangeNotifications] = reactExports.useState(DEFAULT_SETTINGS.mediaTrackChangeNotifications);
  const [performanceEnabled, setPerformanceEnabled] = reactExports.useState(DEFAULT_SETTINGS.performanceEnabled);
  const [performanceAlertsEnabled, setPerformanceAlertsEnabled] = reactExports.useState(DEFAULT_SETTINGS.performanceAlertsEnabled);
  const [fileShelfEnabled, setFileShelfEnabled] = reactExports.useState(DEFAULT_SETTINGS.fileShelfEnabled);
  const [clearSessionsEnabled, setClearSessionsEnabled] = reactExports.useState(DEFAULT_SETTINGS.clearSessionsEnabled);
  const [clipboardHistoryEnabled, setClipboardHistoryEnabled] = reactExports.useState(DEFAULT_SETTINGS.clipboardHistoryEnabled);
  const [terminalEnabled, setTerminalEnabled] = reactExports.useState(DEFAULT_SETTINGS.terminalEnabled);
  const [usageDashboardEnabled, setUsageDashboardEnabled] = reactExports.useState(DEFAULT_SETTINGS.usageDashboardEnabled);
  const [terminalSavedCommands, setTerminalSavedCommands] = reactExports.useState(DEFAULT_SETTINGS.terminalSavedCommands);
  const [toolboxReopenMode, setToolboxReopenMode] = reactExports.useState(DEFAULT_SETTINGS.toolboxReopenMode);
  const [islandAppearance, setIslandAppearance] = reactExports.useState(DEFAULT_SETTINGS.islandAppearance);
  const [appearanceImageDataUrl, setAppearanceImageDataUrl] = reactExports.useState(null);
  const [appearanceTemplate, setAppearanceTemplate] = reactExports.useState(DEFAULT_SETTINGS.appearanceTemplate);
  const [requestedToolboxModule, setRequestedToolboxModule] = reactExports.useState(null);
  reactExports.useEffect(()=>{if(atollPanelMode)setRequestedToolboxModule({id:"agent",nonce:Date.now()});},[atollPanelMode]);
  const [pillFileDragActive, setPillFileDragActive] = reactExports.useState(false);
  const fileDropLatest = reactExports.useRef({ enabled: false, openShelf: () => {} });
  const [systemStatus, setSystemStatus] = reactExports.useState(null);
  const systemStatusEnabled = !!systemStatus && Object.values(systemStatus).some(value => value && typeof value === "object" && value.enabled);
  const lastSystemNoticeRef = reactExports.useRef("");
  const [exitingSystemNotice, setExitingSystemNotice] = reactExports.useState(null);
  const [mediaState, setMediaState] = reactExports.useState({ active: false });
  const [lyricsState, setLyricsState] = reactExports.useState({ status: "idle", lines: [], plainText: "" });
  const [performanceState, setPerformanceState] = reactExports.useState({ cpuPct: 0, memoryPct: 0, processes: [] });
  const [performanceAlert, setPerformanceAlert] = reactExports.useState("");
  const previousTrackRef = reactExports.useRef("");
  const highLoadSinceRef = reactExports.useRef(0);
  const performanceAlertTimerRef = reactExports.useRef(null);
  const [tokenBurnTotal, setTokenBurnTotal] = reactExports.useState(0);
  const [agentSetupReports, setAgentSetupReports] = reactExports.useState(null);
  // B-6 Session Recaps：岛收起期间按会话累计 phase 迁移，展开时冻结展示。
  const sessionRecapsRef = reactExports.useRef(new Map());
  const prevPhasesRef = reactExports.useRef(new Map());
  const [sessionRecaps, setSessionRecaps] = reactExports.useState(() => new Map());
  reactExports.useEffect(() => {
    if (notchStatus === "opened") {
      setSessionRecaps(new Map(sessionRecapsRef.current));
    } else {
      // 开始新的离开周期：清零后重新累计；存量 phase 基线避免启动误计。
      sessionRecapsRef.current = new Map();
      prevPhasesRef.current = new Map(useSessionStore.getState().sessions.map((s) => [s.id, s.phase]));
      setSessionRecaps(new Map());
    }
  }, [notchStatus]);
  reactExports.useEffect(() => {
    if (notchStatus === "opened") {
      prevPhasesRef.current = new Map(sessions.map((s) => [s.id, s.phase]));
      return;
    }
    const prev = prevPhasesRef.current;
    for (const session of sessions) {
      const before = prev.get(session.id);
      if (before === undefined || before === session.phase) continue;
      let recap = sessionRecapsRef.current.get(session.id);
      if (!recap) {
        recap = { approval: 0, completed: 0, failed: 0 };
        sessionRecapsRef.current.set(session.id, recap);
      }
      if (session.phase === "waitingForApproval" || session.phase === "waitingForAnswer") recap.approval += 1;
      else if (session.phase === "completed") recap.completed += 1;
      else if (session.phase === "failed") recap.failed += 1;
      prev.set(session.id, session.phase);
    }
  }, [sessions, notchStatus]);
  reactExports.useEffect(() => {
    let disposed = false;
    const refreshAgentSetup = () => {
      window.islandBridge?.getAgentSetupStatus?.().then((reports) => {
        if (!disposed) setAgentSetupReports(Array.isArray(reports) ? reports : []);
      }).catch(() => { /* 状态拉取失败时保持未知,不误显引导 */ });
    };
    refreshAgentSetup();
    const setupTimer = setInterval(refreshAgentSetup, 30000);
    window.addEventListener("focus", refreshAgentSetup);
    return () => {
      disposed = true;
      clearInterval(setupTimer);
      window.removeEventListener("focus", refreshAgentSetup);
    };
  }, []);
  const [autoCollapseDurationMs, setAutoCollapseDurationMs] = reactExports.useState(
    DEFAULT_SETTINGS.completionPopupDurationSec * 1e3
  );
  reactExports.useEffect(() => {
    window.islandBridge?.getStatsSnapshot("today").then((snap) => {
      if (snap) {
        setTokenBurnTotal(snap.totalInputTokens + snap.totalOutputTokens + snap.totalCacheReadTokens + snap.totalCacheCreationTokens);
      }
    });
    const offBurn = window.islandBridge?.onTodayBurnUpdate((total) => {
      setTokenBurnTotal(total);
    });
    window.islandBridge?.getSettings().then((s) => {
      setAutoCollapseDurationMs(s.completionPopupDurationSec * 1e3);
      setPillFirstRow(s.pillFirstRow);
      setHoverToOpen(s.hoverToOpen);
      setAutoCollapseOnMouseLeave(s.autoCollapseOnMouseLeave);
      setShowUsageQuota(s.showUsageQuota);
      setMediaEnabled(s.mediaEnabled);
      setMediaTrackChangeNotifications(s.mediaTrackChangeNotifications);
      setPerformanceEnabled(s.performanceEnabled);
      setPerformanceAlertsEnabled(s.performanceAlertsEnabled);
      setFileShelfEnabled(s.fileShelfEnabled);
      setClearSessionsEnabled(s.clearSessionsEnabled);
      setClipboardHistoryEnabled(s.clipboardHistoryEnabled);
      setTerminalEnabled(s.terminalEnabled);
      setUsageDashboardEnabled(s.usageDashboardEnabled);
      setTerminalSavedCommands(s.terminalSavedCommands || []);
      setToolboxReopenMode(s.toolboxReopenMode || "agent");
      setIslandAppearance(s.islandAppearance);
      setAppearanceTemplate(s.appearanceTemplate);
    });
    const offSettings = window.islandBridge?.onSettingsChanged((s) => {
      setAutoCollapseDurationMs(s.completionPopupDurationSec * 1e3);
      setPillFirstRow(s.pillFirstRow);
      setHoverToOpen(s.hoverToOpen);
      setAutoCollapseOnMouseLeave(s.autoCollapseOnMouseLeave);
      setShowUsageQuota(s.showUsageQuota);
      setMediaEnabled(s.mediaEnabled);
      setMediaTrackChangeNotifications(s.mediaTrackChangeNotifications);
      setPerformanceEnabled(s.performanceEnabled);
      setPerformanceAlertsEnabled(s.performanceAlertsEnabled);
      setFileShelfEnabled(s.fileShelfEnabled);
      setClearSessionsEnabled(s.clearSessionsEnabled);
      setClipboardHistoryEnabled(s.clipboardHistoryEnabled);
      setTerminalEnabled(s.terminalEnabled);
      setUsageDashboardEnabled(s.usageDashboardEnabled);
      setTerminalSavedCommands(s.terminalSavedCommands || []);
      setToolboxReopenMode(s.toolboxReopenMode || "agent");
      setIslandAppearance(s.islandAppearance);
      setAppearanceTemplate(s.appearanceTemplate);
    });
    return () => {
      offBurn?.();
      offSettings?.();
    };
  }, []);
  reactExports.useEffect(() => {
    // AI customization surface: island background theme (solid / gradient /
    // managed image). Failures fall back to the classic black inside
    // applyIslandAppearance, so a broken image never blanks the island.
    let cancelled = false;
    void applyIslandAppearance(islandAppearance).catch(() => {});
    if (islandAppearance?.kind === "image") {
      window.islandBridge?.getIslandBackgroundImage?.(islandAppearance.imageRef).then((dataUrl) => {
        if (!cancelled) setAppearanceImageDataUrl(typeof dataUrl === "string" ? dataUrl : null);
      }).catch(() => { if (!cancelled) setAppearanceImageDataUrl(null); });
    } else {
      setAppearanceImageDataUrl(null);
    }
    return () => { cancelled = true; };
  }, [islandAppearance]);
  reactExports.useEffect(() => {
    // Active template's five status SVGs (PRD-018 §7.4). The main process
    // owns the builtin fallback; a null result keeps the build-time assets.
    let cancelled = false;
    window.islandBridge?.getActiveTemplateStatusAssets?.().then((result) => {
      if (!cancelled) setIslandPanelStatusAssets(result?.assets ?? null);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appearanceTemplate?.id, appearanceTemplate?.version]);
  reactExports.useEffect(() => {
    const track = mediaState?.active ? `${mediaState.appBundleId}|${mediaState.title}|${mediaState.artist}` : "";
    if (track && previousTrackRef.current && track !== previousTrackRef.current && mediaTrackChangeNotifications && !sessions.some((session) => requiresAttention(session.phase))) pop();
    previousTrackRef.current = track;
  }, [mediaState?.appBundleId, mediaState?.title, mediaState?.artist, mediaState?.active, mediaTrackChangeNotifications, sessions, pop]);
  reactExports.useEffect(() => {
    if (!performanceAlertsEnabled) {
      highLoadSinceRef.current = 0;
      setPerformanceAlert("");
      return;
    }
    const overloaded = performanceState.cpuPct >= 90 || performanceState.memoryPct >= 92;
    if (!overloaded) {
      highLoadSinceRef.current = 0;
      return;
    }
    if (!highLoadSinceRef.current) highLoadSinceRef.current = Date.now();
    if (Date.now() - highLoadSinceRef.current < 10e3 || sessions.some((session) => requiresAttention(session.phase))) return;
    const label = performanceState.cpuPct >= 90
      ? t("performance.alert.cpu", { value: Math.round(performanceState.cpuPct) })
      : t("performance.alert.memory", { value: Math.round(performanceState.memoryPct) });
    setPerformanceAlert(label);
    pop();
    if (performanceAlertTimerRef.current) clearTimeout(performanceAlertTimerRef.current);
    performanceAlertTimerRef.current = setTimeout(() => setPerformanceAlert(""), 6e3);
    highLoadSinceRef.current = Number.POSITIVE_INFINITY;
  }, [performanceState.cpuPct, performanceState.memoryPct, performanceAlertsEnabled, sessions, pop]);
  reactExports.useEffect(() => {
    let mounted2 = true;
    const bridge = window.islandBridge;
    bridge?.getSystemStatus?.().then((state) => mounted2 && state && setSystemStatus(state)).catch(() => {});
    const offSystem = bridge?.onSystemStatus?.((state) => setSystemStatus(state));
    bridge?.getMediaState?.().then((state) => mounted2 && state && setMediaState(state));
    bridge?.getLyricsState?.().then((state) => mounted2 && state && setLyricsState(state));
    bridge?.getPerformanceState?.().then((state) => mounted2 && state && setPerformanceState(state));
    const offMedia = bridge?.onMediaStateUpdate?.((state) => setMediaState(state));
    const offLyrics = bridge?.onLyricsStateUpdate?.((state) => setLyricsState(state));
    const offPerformance = bridge?.onPerformanceUpdate?.((state) => setPerformanceState(state));
    return () => {
      mounted2 = false;
      offSystem?.();
      offMedia?.();
      offLyrics?.();
      offPerformance?.();
    };
  }, []);
  reactExports.useEffect(() => {
    let mounted2 = true;
    const bridge = window.islandBridge;
    if (!bridge?.getSettings) return;
    bridge.getSettings().then((settings) => {
      if (!mounted2) return;
      setPanelMaxHeightPx(clampPanelMaxHeightPx(settings.panelMaxHeightPx));
    }).catch(() => {
      if (!mounted2) return;
      setPanelMaxHeightPx(ISLAND_PANEL_MAX_HEIGHT_DEFAULT_PX);
    });
    const unsubscribe = bridge.onSettingsChanged?.((settings) => {
      if (!mounted2) return;
      setPanelMaxHeightPx(clampPanelMaxHeightPx(settings.panelMaxHeightPx));
    });
    return () => {
      mounted2 = false;
      unsubscribe?.();
    };
  }, []);
  reactExports.useEffect(() => {
    setMounted(true);
  }, []);
  reactExports.useEffect(() => {
    if (!mounted) return;
    const warmupStartTimer = setTimeout(() => {
      open();
      warmupCloseTimerRef.current = setTimeout(() => {
        close();
      }, 600);
    }, 100);
    return () => {
      clearTimeout(warmupStartTimer);
      if (warmupCloseTimerRef.current)
        clearTimeout(warmupCloseTimerRef.current);
    };
  }, [mounted]);
  reactExports.useEffect(() => {
    const rendererClosedState = {
      notchHeight: notchInfo.hasNotch ? notchInfo.notchHeight : notchInfo.menuBarHeight > 0 && notchInfo.menuBarHeight < 40 ? notchInfo.menuBarHeight : 24,
      notchWidth: notchInfo.hasNotch ? notchInfo.notchWidth : 126
    };
    if (!notchInfo.hasNotch) {
      console.warn(
        "[notch-diagnostics][renderer:IslandApp] hasNotch=false, using no-notch fallback dimensions",
        {
          notchInfo,
          rendererClosedState
        }
      );
    }
  }, [notchInfo]);
  reactExports.useEffect(() => {
    return () => {
      if (hoverOpenTimer.current) clearTimeout(hoverOpenTimer.current);
      if (mouseLeaveCloseTimer.current)
        clearTimeout(mouseLeaveCloseTimer.current);
      if (attentionNotifTimer.current)
        clearTimeout(attentionNotifTimer.current);
      if (resizeWindowTimerRef.current)
        clearTimeout(resizeWindowTimerRef.current);
      if (collapsePanelToPillTimerRef.current)
        clearTimeout(collapsePanelToPillTimerRef.current);
    };
  }, []);
  const collapsePanelToPill = reactExports.useCallback(() => {
    if (mouseLeaveCloseTimer.current) {
      clearTimeout(mouseLeaveCloseTimer.current);
      mouseLeaveCloseTimer.current = null;
    }
    if (autoCollapseTimer.current) {
      clearTimeout(autoCollapseTimer.current);
      autoCollapseTimer.current = null;
    }
    if (attentionNotifTimer.current) {
      clearTimeout(attentionNotifTimer.current);
      attentionNotifTimer.current = null;
    }
    if (hoverOpenTimer.current) {
      clearTimeout(hoverOpenTimer.current);
      hoverOpenTimer.current = null;
    }
    if (collapsePanelToPillTimerRef.current) {
      clearTimeout(collapsePanelToPillTimerRef.current);
      collapsePanelToPillTimerRef.current = null;
    }
    const enabledModules = enabledToolboxModules({ fileShelfEnabled, clipboardHistoryEnabled, terminalEnabled, usageDashboardEnabled, systemStatusEnabled });
    const resumeFullTerminal = activeModuleRef.current === "terminal" && terminalFullRef.current;
    const nextModule = resumeFullTerminal
      ? "terminal"
      : resolveToolboxReopenModule({
          mode: toolboxReopenMode,
          lastModule: activeModuleRef.current,
          enabled: enabledModules
        });
    setRequestedToolboxModule({ id: nextModule, nonce: Date.now() });
    window.islandBridge?.leaveIsland();
    close();
    clearSurface();
    window.islandBridge?.surfaceDismissed();
  }, [clipboardHistoryEnabled, close, clearSurface, fileShelfEnabled, terminalEnabled, usageDashboardEnabled, toolboxReopenMode, systemStatusEnabled]);
  reactExports.useEffect(() => {
    const handleWindowBlur = event => {
      if (event.type === "blur" && document.querySelector('.terminal-native-host[data-native-visible="true"]')) return;
      const followUpFocused = isFollowUpActiveRef.current
        && document.activeElement?.closest?.("[data-follow-up-input]");
      // 失焦即隐身——不再受 autoCollapseOnMouseLeave 开关阻断。该开关的旧语义
      // （收起成胶囊）与"完全隐身"诉求冲突：开关关闭时旧逻辑完全不隐藏，岛会
      // 常驻成黑胶囊。这里只要可见且非 follow-up 输入聚焦就隐身。
      const shouldCollapse = shouldCollapseOnFocusLoss({
        isVisible: mounted,
        enabled: true,
        followUpFocused: Boolean(followUpFocused)
      });
      if (!shouldCollapse) {
        focusLossHandledRef.current = false;
        if (followUpFocused) pendingFollowUpDismissRef.current = true;
        return;
      }
      // Electron's native blur and the DOM blur can arrive for the same focus
      // transition; collapse once to avoid duplicate surface acknowledgements.
      if (focusLossHandledRef.current) return;
      focusLossHandledRef.current = true;
      pendingFollowUpDismissRef.current = false;
      if (resolveFocusLossPresentation({ isVisible: mounted, followUpFocused }) !== "pill") return;
      collapsePanelToPill();
    };
    const handleWindowFocus = () => {
      focusLossHandledRef.current = false;
    };
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("workisland-window-blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    return () => {
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("workisland-window-blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [collapsePanelToPill, mounted]);
  const notchStatusRef = reactExports.useRef(notchStatus);
  reactExports.useEffect(() => {
    const prev = notchStatusRef.current;
    notchStatusRef.current = notchStatus;
    if (notchStatus === "opened" && prev !== "opened") {
      window.islandBridge?.panelExpanded();
    } else if (notchStatus !== "opened" && prev === "opened") {
      window.islandBridge?.panelCollapsed();
    }
  }, [notchStatus]);
  const handleOpenSettings = reactExports.useCallback((tab) => {
    if (tab) {
      window.islandBridge?.openSettingsTab(tab);
    } else {
      window.islandBridge?.openSettings();
    }
    if (collapsePanelToPillTimerRef.current) {
      clearTimeout(collapsePanelToPillTimerRef.current);
    }
    collapsePanelToPillTimerRef.current = setTimeout(() => {
      collapsePanelToPill();
      collapsePanelToPillTimerRef.current = null;
    }, 150);
  }, [collapsePanelToPill]);
  const handleOpenAbout = reactExports.useCallback(() => {
    window.islandBridge?.openAbout();
    if (collapsePanelToPillTimerRef.current) {
      clearTimeout(collapsePanelToPillTimerRef.current);
    }
    collapsePanelToPillTimerRef.current = setTimeout(() => {
      collapsePanelToPill();
      collapsePanelToPillTimerRef.current = null;
    }, 150);
  }, [collapsePanelToPill]);
  const handleUpdateDownload = reactExports.useCallback(() => {
    window.islandBridge?.downloadUpdate?.().catch(() => {});
  }, []);
  const handleUpdateInstall = reactExports.useCallback(() => {
    window.islandBridge?.installUpdate?.().catch(() => {});
  }, []);
  const handleOpenReleaseNotes = reactExports.useCallback(() => {
    const url = useSessionStore.getState().updateState?.releaseUrl;
    if (url) window.islandBridge?.openExternal?.(url);
  }, []);
  reactExports.useLayoutEffect(() => {
    const el = panelLayerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      if (el.scrollHeight > 0) setPanelHeight(el.scrollHeight);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  reactExports.useEffect(() => {
    if (!surface) return;
    // A previously displayed Agent surface may expire or lose its session
    // while the user is reading a terminal. It no longer owns this page.
    if (isTerminalPageVisible()) return;
    if (mouseLeaveCloseTimer.current) {
      clearTimeout(mouseLeaveCloseTimer.current);
      mouseLeaveCloseTimer.current = null;
    }
    if (attentionNotifTimer.current) {
      clearTimeout(attentionNotifTimer.current);
      attentionNotifTimer.current = null;
    }
    if (collapsePanelToPillTimerRef.current) {
      clearTimeout(collapsePanelToPillTimerRef.current);
      collapsePanelToPillTimerRef.current = null;
    }
    highlightRef.current = armNotificationHighlight(highlightRef.current, {
      reason: openReason,
      sessionId: surface.actionableSessionId
    });
    open();
    const focusedSession = (surface.type === "sessionList" || surface.type === "completion") && surface.actionableSessionId ? sessions.find((s) => s.id === surface.actionableSessionId) : void 0;
    if ((surface.type === "sessionList" || surface.type === "completion") && surface.actionableSessionId && !focusedSession) {
      close();
      clearSurface();
      window.islandBridge?.surfaceDismissed();
      return;
    }
    return () => {
      if (attentionNotifTimer.current) clearTimeout(attentionNotifTimer.current);
    };
  }, [surface, sessions, openReason]);
  reactExports.useEffect(() => {
    const isOpened = notchStatus === "opened";
    const opening = isOpened && !highlightWasOpen.current;
    highlightWasOpen.current = isOpened;
    if (!opening) {
      if (!isOpened) setHighlightSessionId(null);
      return;
    }
    const taken = takeHighlightOnOpen(highlightRef.current, true);
    highlightRef.current = taken.state;
    setHighlightSessionId(taken.sessionId);
    if (!taken.sessionId) return;
    const timer = setTimeout(() => setHighlightSessionId((current) => current === taken.sessionId ? null : current), NOTIFICATION_HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [notchStatus]);
  // 通知自动收起计时器：只在 surface 变化时设定一次，不依赖 sessions。
  // 旧逻辑把计时器放在 [surface, sessions] 依赖的 effect 里，导致任务运行期间
  // 每次 session 更新（每秒多次）都重置 5 秒计时器，surface 一直不收起，
  // "时间抓不住"。现在 surface 一旦弹出就稳定倒数 autoCollapseDurationMs。
  reactExports.useEffect(() => {
    if (!surface) return;
    if (openReason !== "notification" || !notificationAutoDismiss) return;
    if (isFollowUpActiveRef.current || isToolboxInteractionFocused() || isTerminalPageVisible()) return;
    if (autoCollapseTimer.current) clearTimeout(autoCollapseTimer.current);
    autoCollapseTimer.current = setTimeout(() => {
      autoCollapseTimer.current = null;
      // The user may have entered the terminal after this timer was scheduled.
      if (isTerminalPageVisible()) return;
      clearSurface();
      close();
      window.islandBridge?.surfaceDismissed();
    }, surface.autoDismissMs ?? autoCollapseDurationMs);
    return () => {
      if (autoCollapseTimer.current) clearTimeout(autoCollapseTimer.current);
    };
  }, [surface, openReason, notificationAutoDismiss, autoCollapseDurationMs, close, clearSurface]);
  reactExports.useEffect(() => {
    if (!onboardingExpand) return;
    setOnboardingExpand(false);
  }, [onboardingExpand]);
  reactExports.useEffect(() => {
    const notice = systemNotice(systemStatus);
    if (!notice) return;
    const key = `${notice.kind}:${notice.at}`;
    if (key === lastSystemNoticeRef.current) return;
    lastSystemNoticeRef.current = key;
    if (!shouldPresentSystemNotice({ state: systemStatus, hasAttention: sessions.some(session => requiresAttention(session.phase)), isOpen: notchStatus === "opened", surfaceType: surface?.type })) return;
    presentSurface({ type: "systemStatus", notice, autoDismissMs: 5000 }, "notification", true);
  }, [systemStatus, sessions, notchStatus, surface?.type, presentSurface]);
  reactExports.useEffect(() => {
    if (surface?.type === "systemStatus") { setExitingSystemNotice(surface); return; }
    if (notchStatus === "opened") { setExitingSystemNotice(null); return; }
    const timer = setTimeout(() => setExitingSystemNotice(null), CLOSE_WINDOW_RESIZE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [surface, notchStatus]);
  const displaySurface = surface || (notchStatus === "closed" ? exitingSystemNotice : null);
  const isSystemNotice = displaySurface?.type === "systemStatus";
  const notchH = notchInfo.hasNotch ? notchInfo.notchHeight : notchInfo.menuBarHeight > 0 && notchInfo.menuBarHeight < 40 ? notchInfo.menuBarHeight : 24;
  const notchW = notchInfo.hasNotch ? notchInfo.notchWidth : 126;
  const hasAttention = sessions.some((s) => requiresAttention(s.phase));
  const visibleCount = sessions.filter(isVisibleInIsland).length;
  const phase = dominantPhase(sessions);
  const closedTopR = 8;
  const closedBottomR = 10;
  const openedTopR = 24;
  const openedBottomR = 18;
  const maxPillBodyWidth = getIslandMaxBodyWidth({
    bottomRadius: closedBottomR,
    topRadius: closedTopR,
    windowWidth: WINDOW_W
  });
  const maxPanelBodyWidth = getIslandMaxBodyWidth({
    bottomRadius: openedBottomR,
    topRadius: openedTopR,
    windowWidth: WINDOW_W
  });
  const noticeLayout = systemNoticeLayout({ hasNotch: notchInfo.hasNotch, notchHeight: notchH, notchWidth: notchW, maxWidth: maxPanelBodyWidth });
  function getPillExtra() {
    let extra;
    if (notchInfo.hasNotch) {
      extra = visibleCount > 0 ? 72 : systemStatus?.capture?.active || systemStatus?.downloads?.active || systemNotice(systemStatus) ? 76 : mediaState?.active && mediaState?.title ? 96 : 62;
    } else if (visibleCount === 0 || phase === null) {
      extra = 72;
    } else {
      switch (phase) {
        case "waitingForApproval":
        case "waitingForAnswer":
          extra = 108;
          break;
        case "completed":
          extra = 112;
          break;
        case "running":
          extra = 100;
          break;
        default: {
          extra = 100;
        }
      }
    }
    return extra;
  }
  const visibleSessions = sessions.filter(isVisibleInIsland);
  const sideNoticeModel = sideNoticeFromSessions(visibleSessions);
  const sideNotice = sideNoticeModel ? {
    ...sideNoticeModel,
    right: sideNoticeModel.rightCount
      ? t(sideNoticeModel.rightKey, { count: sideNoticeModel.rightCount })
      : t(sideNoticeModel.rightKey)
  } : null;
  const pillExtra = Math.max(getPillExtra(), sideNotice ? 200 : 0);
  const pillWidth = Math.min(Math.max(notchW, 126) + pillExtra, maxPillBodyWidth);
  const desiredPanelWidth = isSystemNotice ? noticeLayout.width : notchInfo.screenWidth > 0 ? Math.max(680, Math.min(740, notchInfo.screenWidth * 0.46)) : 680;
  const panelWidth = Math.min(desiredPanelWidth, maxPanelBodyWidth);
  const effectivePanelMaxHeightPx=atollPanelMode ? Math.max(panelMaxHeightPx,Math.min(640,notchInfo.screenHeight-notchH-64)) : panelMaxHeightPx;
  const isOpen = notchStatus === "opened";
  const actualPanelH = isSystemNotice ? noticeLayout.height : Math.max(
    notchH + 40,
    Math.min(panelHeight, WINDOW_H - 10)
  );
  const maxExpandedWindowHeight = Math.min(
    WINDOW_H,
    (isSystemNotice ? noticeLayout.height : effectivePanelMaxHeightPx) + OPEN_WINDOW_SHADOW_MARGIN_PX
  );
  reactExports.useLayoutEffect(() => {
    window.islandBridge?.setInteractionBounds?.({
      x: (WINDOW_W - panelWidth) / 2,
      y: 0,
      width: panelWidth,
      height: actualPanelH
    });
  }, [actualPanelH, panelWidth]);
  reactExports.useEffect(() => {
    const bridge = window.islandBridge;
    if (!bridge?.resizeWindow) return;
    if (resizeWindowTimerRef.current) {
      clearTimeout(resizeWindowTimerRef.current);
      resizeWindowTimerRef.current = null;
    }
    if (notchStatus === "opened" || transitionClass === "is-opening") {
      bridge.resizeWindow(maxExpandedWindowHeight);
      return void 0;
    }
    const delay = transitionClass === "is-closing" ? CLOSE_WINDOW_RESIZE_DELAY_MS : 0;
    resizeWindowTimerRef.current = setTimeout(() => {
      bridge.syncClosedWindow?.();
      resizeWindowTimerRef.current = null;
    }, delay);
    return () => {
      if (resizeWindowTimerRef.current) {
        clearTimeout(resizeWindowTimerRef.current);
        resizeWindowTimerRef.current = null;
      }
    };
  }, [maxExpandedWindowHeight, notchStatus, transitionClass]);
  const closedShape = getIslandClipShape({
    bodyWidth: pillWidth,
    bottom: notchH,
    bottomRadius: closedBottomR,
    topRadius: closedTopR,
    windowWidth: WINDOW_W
  });
  const openedShape = getIslandClipShape({
    bodyWidth: openIslandBodyWidth(panelWidth, maxPanelBodyWidth),
    bottom: actualPanelH,
    bottomRadius: openedBottomR,
    topInset: 0,
    topRadius: openedTopR,
    windowWidth: WINDOW_W
  });
  const baseClipPath = mounted ? isOpen ? openedShape.clipPath : closedShape.clipPath : closedShape.clipPath;
  const transition = mounted ? transitionClass : "";
  // 贴边落位（可选附件）：落位是 notch 时下面每个表达式都退回原样。
  const dock = useIslandDock({ mounted, isOpen, transitionClass, actualPanelH, panelHeight, pillWidth, notchH, hoverOpenTimer, requestCollapse: useSessionStore.getState().requestCollapse });
  const wrapSystemIsland = notchInfo.systemDynamicIsland === true && dock.placement !== "floating" && !dock.active;
  const clipPath = wrapSystemIsland
    ? withSystemIslandHole(baseClipPath, {
      windowWidth: WINDOW_W,
      width: notchW,
      height: notchH,
      radius: Math.min(notchH / 2, 18)
    })
    : baseClipPath;
  const appearanceBackgroundShape = isOpen ? openedShape : closedShape;
  const appearanceBackgroundFrameStyle = {
    left: appearanceBackgroundShape.left,
    top: 0,
    width: appearanceBackgroundShape.outerWidth,
    height: isOpen ? actualPanelH : notchH
  };
  const handleMouseEnter = reactExports.useCallback((e) => {
    if (mouseLeaveCloseTimer.current) {
      clearTimeout(mouseLeaveCloseTimer.current);
      mouseLeaveCloseTimer.current = null;
    }
    pendingFollowUpDismissRef.current = false;
    if (autoCollapseTimer.current) clearTimeout(autoCollapseTimer.current);
    if (attentionNotifTimer.current) {
      clearTimeout(attentionNotifTimer.current);
      attentionNotifTimer.current = null;
    }
    if (resizeWindowTimerRef.current) {
      clearTimeout(resizeWindowTimerRef.current);
      resizeWindowTimerRef.current = null;
    }
    window.islandBridge?.enterIsland();
    if (hoverToOpen && notchStatus === "closed") {
      window.islandBridge?.triggerHaptic();
      hoverOpenTimer.current = setTimeout(() => {
        if (!surface) presentSurface({ type: "sessionList" }, "hover");
        open();
      }, HOVER_OPEN_DELAY_MS);
    }
  }, [hoverToOpen, notchStatus, open, presentSurface, surface]);
  const reportActiveModule = reactExports.useCallback((module) => {
    activeModuleRef.current = module;
  }, []);
  const reportTerminalFull = reactExports.useCallback((full) => {
    terminalFullRef.current = Boolean(full);
  }, []);
  const handleMouseLeave = reactExports.useCallback(() => {
    if (hoverOpenTimer.current) {
      clearTimeout(hoverOpenTimer.current);
      hoverOpenTimer.current = null;
    }
    window.islandBridge?.leaveIsland();
    // 鼠标离开后收成默认胶囊，保持左侧角色可见。
    if(atollPanelMode)return;
    if (!isOpen) return;
    const isFollowUpFocused = isFollowUpActiveRef.current && document.hasFocus() && document.activeElement?.closest("[data-follow-up-input]");
    if (isFollowUpFocused || isToolboxInteractionFocused()) {
      pendingFollowUpDismissRef.current = true;
      return;
    }
    mouseLeaveCloseTimer.current = setTimeout(() => {
      if (isToolboxInteractionFocused()) return;
      collapsePanelToPill();
    }, MOUSE_LEAVE_CLOSE_DELAY_MS);
  }, [collapsePanelToPill, isOpen, atollPanelMode]);
  reactExports.useEffect(() => {
    if (!terminalReveal) return;
    setRequestedToolboxModule({ id: "terminal", nonce: terminalReveal.nonce });
    presentSurface({ type: "sessionList" }, "click"); open();
  }, [terminalReveal, presentSurface, open]);
  reactExports.useEffect(() => {
    document.documentElement.toggleAttribute('data-terminal-dock-over', Boolean(terminalDrag?.active && terminalDrag.from === 'desktop' && terminalDrag.over));
    return () => document.documentElement.removeAttribute('data-terminal-dock-over');
  }, [terminalDrag]);
  reactExports.useEffect(() => {
    if (!terminalEnabled || (!isOpen && !terminalDrag?.active)) return;
    let frame;
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
      const target = document.querySelector(isOpen ? '.island-panel-layer' : '.pill');
      const r = target?.getBoundingClientRect(); if (r?.width && r?.height) window.islandBridge?.setTerminalDockBounds?.({ x: r.x, y: r.y, width: r.width, height: r.height });
    }); };
    const observer = new ResizeObserver(update);
    for (const target of document.querySelectorAll('.island-panel-layer,.pill')) observer.observe(target);
    window.addEventListener('resize', update); update();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', update); };
  }, [isOpen, terminalEnabled, terminalDrag?.active]);
  const handlePillClick = reactExports.useCallback(() => {
    if (mouseLeaveCloseTimer.current) {
      clearTimeout(mouseLeaveCloseTimer.current);
      mouseLeaveCloseTimer.current = null;
    }
    if (hoverOpenTimer.current) {
      clearTimeout(hoverOpenTimer.current);
      hoverOpenTimer.current = null;
    }
    if (collapsePanelToPillTimerRef.current) {
      clearTimeout(collapsePanelToPillTimerRef.current);
      collapsePanelToPillTimerRef.current = null;
    }
    if (!surface) presentSurface({ type: "sessionList" }, "click");
    open();
  }, [open, presentSurface, surface]);
  fileDropLatest.current = {
    enabled: fileShelfEnabled,
    openShelf: () => {
      setRequestedToolboxModule({ id: "shelf", nonce: Date.now() });
      handlePillClick();
    }
  };
  reactExports.useEffect(() => {
    let dragExitTimer = null;
    const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes("Files");
    const onDragEnter = (event) => {
      if (!fileDropLatest.current.enabled || !hasFiles(event)) return;
      if (dragExitTimer) {
        clearTimeout(dragExitTimer);
        dragExitTimer = null;
      }
      event.preventDefault();
      setPillFileDragActive(true);
      window.islandBridge?.setFileDragActive?.(true);
      fileDropLatest.current.openShelf();
    };
    const onDragOver = (event) => {
      if (!fileDropLatest.current.enabled || !hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    };
    const onDrop = async (event) => {
      // Always clear first: the drop target may have changed while the Island
      // expanded, but the collapsed pill must never retain its green state.
      setPillFileDragActive(false);
      window.islandBridge?.setFileDragActive?.(false);
      if (!fileDropLatest.current.enabled || !hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const internalShelfValue = event.dataTransfer.getData("application/x-workisland-shelf-id");
      if (internalShelfValue && event.target?.closest?.(".shelf-share-zone")) {
        let shared = false;
        let error = "";
        try {
          let ids;
          try { ids = JSON.parse(internalShelfValue); } catch { ids = [internalShelfValue]; }
          const result = await window.islandBridge?.shareShelfItemsViaDefault?.(Array.isArray(ids) ? ids : [ids]);
          shared = result?.ok === true;
          if (!shared) error = t("shelf.error.systemShareUnavailable");
        } catch (shareError) {
          error = shareError?.message || t("shelf.error.systemShareUnavailable");
        }
        window.dispatchEvent(new CustomEvent("workisland:shelf-drop-result", { detail: { addedCount: 0, shared, error } }));
        return;
      }
      const files = Array.from(event.dataTransfer.files || []);
      for (const item of Array.from(event.dataTransfer.items || [])) {
        if (item.kind !== "file") continue;
        const file = item.getAsFile?.();
        if (file && !files.includes(file)) files.push(file);
      }
      const uriList = event.dataTransfer.getData("text/uri-list") || event.dataTransfer.getData("text/plain");
      let added = [];
      let error = "";
      try {
        added = await window.islandBridge?.addShelfDrop?.(files, uriList) || [];
      } catch (dropError) {
        error = dropError?.message || t("shelf.error.readFailed");
      }
      window.dispatchEvent(new CustomEvent("workisland:shelf-drop-result", {
        detail: { addedCount: added.length, error }
      }));
      if (added.length) {
        fileDropLatest.current.openShelf();
      }
    };
    const resetDragState = () => {
      setPillFileDragActive(false);
      window.islandBridge?.setFileDragActive?.(false);
    };
    const stopNativeDropListener = window.islandBridge?.onNativeShelfDropResult?.((result) => {
      resetDragState();
      const addedCount = Number(result?.addedCount || 0);
      window.dispatchEvent(new CustomEvent("workisland:shelf-drop-result", {
        detail: { addedCount, shared: result?.shared === true, error: result?.error || "" }
      }));
      if (addedCount > 0 || result?.shared === true) fileDropLatest.current.openShelf();
    });
    const onDragLeave = (event) => {
      if (event.relatedTarget != null) return;
      if (dragExitTimer) clearTimeout(dragExitTimer);
      // Expansion can briefly report a null relatedTarget while Finder still
      // owns the drag. Delay unlock so the new shelf surface can receive drop.
      dragExitTimer = setTimeout(resetDragState, 350);
    };
    // Capture-phase listeners stay mounted for the whole renderer lifetime.
    // This prevents Electron/macOS from losing drop when expansion replaces
    // the element underneath the cursor during an active Finder drag.
    document.addEventListener("dragenter", onDragEnter, true);
    document.addEventListener("dragover", onDragOver, true);
    document.addEventListener("dragleave", onDragLeave, true);
    document.addEventListener("drop", onDrop, true);
    return () => {
      if (dragExitTimer) clearTimeout(dragExitTimer);
      document.removeEventListener("dragenter", onDragEnter, true);
      document.removeEventListener("dragover", onDragOver, true);
      document.removeEventListener("dragleave", onDragLeave, true);
      document.removeEventListener("drop", onDrop, true);
      window.islandBridge?.setFileDragActive?.(false);
      stopNativeDropListener?.();
    };
  }, []);
  const handlePetButtonClick = reactExports.useCallback((event) => {
    event.stopPropagation();
    if (hoverOpenTimer.current) {
      clearTimeout(hoverOpenTimer.current);
      hoverOpenTimer.current = null;
    }
    const screenX = event.screenX > 0 ? event.screenX : window.screenX + window.innerWidth / 2;
    const screenY = event.screenY > 0 ? event.screenY + 64 : window.screenY + 80;
    window.islandBridge?.triggerHaptic();
    window.islandBridge?.dragToPet(screenX, screenY);
  }, []);
  const toggleExpandLatest = reactExports.useRef({ notchStatus, collapsePanelToPill, handlePillClick });
  toggleExpandLatest.current = { notchStatus, collapsePanelToPill, handlePillClick };
  reactExports.useEffect(() => {
    if (toggleExpandTick === 0) return;
    const { notchStatus: ns, collapsePanelToPill: collapse, handlePillClick: click } = toggleExpandLatest.current;
    if (ns === "opened") {
      collapse();
    } else {
      click();
    }
  }, [toggleExpandTick]);
  reactExports.useEffect(() => {
    if (collapseTick === 0) return;
    collapsePanelToPill();
  }, [collapseTick]);
  reactExports.useEffect(() => {
    if (switchSessionTick === 0) return;
    const visible = sessions.filter(isVisibleInIsland).sort((a, b) => b.updatedAt - a.updatedAt);
    if (visible.length === 0) return;
    const currentId = surface?.type === "sessionList" ? surface.actionableSessionId : void 0;
    const currentIdx = currentId ? visible.findIndex((s) => s.id === currentId) : -1;
    let nextIdx;
    if (currentIdx === -1) {
      nextIdx = switchSessionDirection === "down" ? 0 : visible.length - 1;
    } else {
      nextIdx = switchSessionDirection === "down" ? Math.min(currentIdx + 1, visible.length - 1) : Math.max(currentIdx - 1, 0);
    }
    presentSurface({ type: "sessionList", actionableSessionId: visible[nextIdx].id }, "click");
  }, [switchSessionTick]);
  const confirmSessionTick = useSessionStore((s) => s.confirmSessionTick);
  reactExports.useEffect(() => {
    if (confirmSessionTick === 0) return;
    const actionableId = surface?.type === "sessionList" ? surface.actionableSessionId : void 0;
    if (!actionableId) return;
    window.islandBridge?.jumpToSession(actionableId);
    collapsePanelToPill();
  }, [confirmSessionTick]);
  const handleSessionRowClick = reactExports.useCallback(
    (sessionId) => {
      window.islandBridge?.jumpToSession(sessionId);
      collapsePanelToPill();
    },
    [collapsePanelToPill]
  );
  const mini = !isOpen && !dock.active ? collectSubagentMiniIslands(visibleSessions) : { islands: [], overflow: 0 };
  const placedMinis = placeMiniIslands(mini.islands, {
    pillLeft: closedShape.left,
    pillWidth: closedShape.outerWidth,
    windowWidth: WINDOW_W,
    pillHeight: notchH
  });
  const rightMostMini = placedMinis.filter((item) => item.side === "right").at(-1);
  const overflowLeft = Math.min(
    WINDOW_W - 36,
    rightMostMini ? rightMostMini.x + rightMostMini.width + 6 : closedShape.left + closedShape.outerWidth + 8
  );
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      className: `island-pop-wrapper${isPopping ? " is-popping" : ""}${isOpen || transitionClass === "is-opening" ? " is-open" : ""}`,
      style: { position: "fixed", inset: 0, pointerEvents: "none" }
    },
    /* @__PURE__ */ React.createElement(
      "div",
      {
        className: "island-top-bar",
        style: {
          height: isOpen ? openedTopR : closedTopR,
          left: isOpen ? openedShape.left : closedShape.left,
          width: isOpen ? openedShape.outerWidth : closedShape.outerWidth
        }
      }
    ),
    placedMinis.length > 0 && /* @__PURE__ */ React.createElement(
      "div",
      { className: "subagent-minis", "aria-hidden": false },
      placedMinis.map((item) => /* @__PURE__ */ React.createElement(
        "button",
        {
          key: item.id,
          type: "button",
          className: `subagent-mini is-${item.side}`,
          style: { left: item.x, top: item.y, width: item.width, height: item.height },
          title: item.detail ? `${item.label} · ${item.detail}` : item.label,
          "aria-label": t("island.subagent.mini", { label: item.label }),
          onClick: () => {
            presentSurface({ type: "sessionList", actionableSessionId: item.parentSessionId }, "click");
            open();
          }
        },
        /* @__PURE__ */ React.createElement("span", { className: "subagent-mini-label" }, item.label)
      )),
      (mini.overflow + mini.islands.length - placedMinis.length) > 0 && /* @__PURE__ */ React.createElement("span", {
        className: "subagent-mini-overflow",
        style: { left: overflowLeft, top: Math.max(0, (notchH - 22) / 2) }
      }, t("island.subagent.overflow", { count: mini.overflow + mini.islands.length - placedMinis.length }))
    ),
    /* @__PURE__ */ React.createElement(
      "div",
      {
        className: `island ${transition}${dock.islandClass}`,
        style: { clipPath: dock.active ? dock.clipPath : clipPath },
        onMouseEnter: handleMouseEnter,
        onMouseLeave: handleMouseLeave
      },
      appearanceImageDataUrl && /* @__PURE__ */ React.createElement("div", {
        className: "island-background-image",
        "aria-hidden": "true",
        style: { ...appearanceBackgroundFrameStyle, backgroundImage: `url("${appearanceImageDataUrl}")` }
      }),
      appearanceImageDataUrl && /* @__PURE__ */ React.createElement("div", {
        className: "island-background-scrim",
        "aria-hidden": "true",
        style: { ...appearanceBackgroundFrameStyle, backgroundColor: `rgba(0,0,0,${islandAppearance.imageDim ?? 0.35})` }
      }),
      /* @__PURE__ */ React.createElement(
        "div",
        {
          className: `island-pill-layer${isOpen ? " is-hidden" : ""}${pillFileDragActive ? " is-file-drop-target" : ""}`,
          style: dock.pillLayerStyle ?? { width: pillWidth, height: notchH }
        },
        /* @__PURE__ */ React.createElement(DockStatusDot, { dock, phase }),
        /* @__PURE__ */ React.createElement(
          IslandPill,
          {
            sessions,
            hasAttention,
            hasNotch: notchInfo.hasNotch,
            notchWidth: notchW,
            pillWidth,
            sideNotice,
            useNotchMedia: notchInfo.hasNotch,
            visibleCount,
            hasUpdate,
            tokenBurnTotal,
            onClick: handlePillClick,
            onUpdateClick: handleOpenAbout,
            media: mediaEnabled ? mediaState : null,
            performanceAlert,
            systemStatus
          }
        )
      ),
      /* @__PURE__ */ React.createElement(
        "div",
        {
          ref: panelLayerRef,
          className: `island-panel-layer${isOpen ? "" : " is-hidden"}${isSystemNotice ? " is-system-notice" : ""}${dock.panelLayerClass}`,
          style: dock.panelLayerStyle ?? { width: panelWidth }
        },
        /* @__PURE__ */ React.createElement(IslandRenderGuard, { resetKey: `${visibleSessions.map((session) => session.id).join(",")}:${surface?.type || ""}`, fallback: null }, React.createElement(
          IslandPanel,
          {
            sessions,
            hasConnectedAgent: agentSetupReports ? agentSetupReports.some((report) => report?.diagnosis?.status === "ok") : null,
            sessionRecaps,
            surface: displaySurface,
            systemNoticeLayout: noticeLayout,
            notchHeight: notchH,
            notchWidth: notchInfo.hasNotch ? notchInfo.notchWidth + 16 : 0,
            highlightSessionId,
            panelMaxHeightPx: effectivePanelMaxHeightPx,
            onReturnToAtoll: atollPanelMode ? collapsePanelToPill : undefined,
            agentQuotas,
            hasUpdate,
            tokenBurnTotal,
            pillFirstRow,
            showUsageQuota,
            mediaState,
            lyricsState,
            mediaEnabled: !atollPanelMode && mediaEnabled,
            systemStatus,
            performanceState,
            performanceEnabled,
            fileShelfEnabled,
            clearSessionsEnabled,
            clipboardHistoryEnabled,
            terminalEnabled,
            panelOpen: isOpen,
            usageDashboardEnabled,
            terminalSavedCommands,
            requestedToolboxModule,
            requestedTerminalReveal: terminalReveal,
            onAgentNotice: (sessionId) => presentSurface({ type: "sessionList", actionableSessionId: sessionId, visibleSessionIds: [sessionId] }, "click"),
            onSystemDetails: () => {
              window.islandBridge?.surfaceDismissed?.();
              setRequestedToolboxModule({ id: "system-status", nonce: Date.now() });
              presentSurface({ type: "sessionList" }, "click");
            },
            onSessionRowClick: handleSessionRowClick,
            onOpenSettings: handleOpenSettings,
            onOpenAbout: handleOpenAbout,
            onOpenPet: handlePetButtonClick,
            onCollapse: collapsePanelToPill,
            onFollowUpChange: handleFollowUpChange,
            onActiveModuleChange: reportActiveModule,
            onTerminalFullChange: reportTerminalFull,
            updateState,
            onUpdateDownload: handleUpdateDownload,
            onUpdateInstall: handleUpdateInstall,
            onOpenRelease: handleOpenReleaseNotes
          }
        ))
      )
    )
  );
}
void loadPluginAgentMeta(() => window.islandBridge.getPluginAgentMeta());
const root = document.getElementById("root");
const reactRoot = ReactDOM.createRoot(root);
const render = () => reactRoot.render(/* @__PURE__ */ React.createElement(IslandApp, null));
await initializeI18n(window.islandBridge);
render();
onLocaleChange(render);
