"use strict";

const CORE_AGENT_DESCRIPTORS = Object.freeze([
  descriptor("claude", "Claude Code", "#DA7250", "Claude-compatible Hook，支持实时状态、工具活动和 Island 审批。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "session"
  }),
  descriptor("codex", "Codex", "#8EA1FF", "本地 Hook 与 transcript 双通道，支持完成检测、审批和会话回源。", {
    completion: "native", approval: "bridge", question: "observe", jump: "session", approvalConfigurable: true
  }),
  descriptor("qoder", "Qoder CLI（千问办公）", "#6E5ACF", "Qoder CLI Claude-compatible Hook，写 ~/.qoder/settings.json；千问办公（QwenWorkCN）内置的 qoderclicn 与独立 Qoder IDE 共用该配置，连接后收到真实任务事件才算验证。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "app"
  }),
  descriptor("dumate", "DuMate（百度搭子）", "#2932E1", "DuMate 内嵌 OpenCode 运行时，插件写入其用户级配置目录后自动加载（多账号多目录），支持会话状态、工具活动与完成提醒。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "app"
  }),
  descriptor("coco", "Coco", "#7C83FD", "TRAE CLI Hook，支持工具状态、审批和提问。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "workspace", approvalConfigurable: true
  }),
  descriptor("cursor", "Cursor", "#6E7CF6", "Cursor 原生 Hook，支持 Agent turn、Shell、MCP 和文件活动。", {
    completion: "native", approval: "observe", question: "observe", jump: "workspace"
  }),
  descriptor("trae", "TraeCode", "#5967E9", "支持 TraeCode v3.5.66+。连接后还需在 TraeCode 设置 → Hooks 中启用“已配置的 Hooks”，并将运行方式设为“本地自动运行”；收到真实任务事件后才显示已验证。", {
    completion: "native", approval: "observe", question: "observe", jump: "workspace"
  }),
  descriptor("zcode", "ZCode", "#635BFF", "ZCode 原生配置 Hook，支持实时状态、完成提醒和 Island 审批。ZCode 3.10+ 仅加载项目级 Hook（写入使用过的项目的 .zcode/config.json），新项目请先在 ZCode 中打开会话后重新连接。", {
    completion: "native", approval: "bridge", question: "nativeOnly", jump: "app"
  }),
  descriptor("workbuddy", "WorkBuddy", "#2F80ED", "WorkBuddy Claude-compatible Hook，支持完整会话生命周期、Island 审批和应用跳转。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "app"
  }),
  descriptor("codebuddy", "CodeBuddy（国内版）", "#2F80ED", "CodeBuddy 国内版 Claude-compatible Hook，独立连接 ~/.codebuddy/settings.json，支持完整会话生命周期、Island 审批和应用跳转。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "app"
  }),
  descriptor("opencode", "OpenCode", "#6E64D8", "本地插件接入，支持会话、工具、权限和问题交互。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "session"
  }),
  descriptor("sara", "Sara", "#6E64D8", "本地插件接入，支持会话、工具、权限和问题交互。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "session"
  }),
  descriptor("kimi", "Kimi Code", "#6A65D8", "Kimi Code CLI TOML Hook，支持实时状态、工具活动和完成提醒。", {
    completion: "native", approval: "observe", question: "observe", jump: "workspace"
  }),
  descriptor("gemini", "Gemini CLI", "#4B7BEC", "Gemini CLI Hook，支持会话、Agent 和工具事件。", {
    completion: "native", approval: "none", question: "none", jump: "workspace"
  }),
  descriptor("copilot-cli", "GitHub Copilot CLI", "#6E64D8", "Copilot CLI Hook，支持状态、审批和问题交互。", {
    completion: "native", approval: "bridge", question: "bridge", jump: "workspace", approvalConfigurable: true
  }),
  descriptor("hermes", "Hermes", "#626EE3", "Hermes Hook，支持实时状态、工具活动和 token 统计。", {
    completion: "native", approval: "observe", question: "observe", jump: "workspace"
  }),
  descriptor("aiden", "Aiden", "#626EE3", "Aiden Hook，支持会话、工具和审批状态。", {
    completion: "native", approval: "bridge", question: "observe", jump: "workspace"
  }),
  descriptor("dsh", "DeepSeek Harness", "#4D6BFE", "自动识别正在运行的 DSH_HOME 与 profile，安装生命周期插件。桌面版 DeepSeek Harness 使用应用自带的 dsh 写入保留的 desktop profile，需要先完全退出应用；重启后支持会话状态、任务消息、运行活动和完成提醒。", {
    completion: "native", approval: "bridge", question: "observe", jump: "app"
  }),
  descriptor("traex", "TRAE CLI", "#626EE3", "TRAE CLI Hook，支持会话、工具和 Island 审批；不监控 Trae 桌面端会话。", {
    completion: "native", approval: "bridge", question: "observe", jump: "workspace", approvalConfigurable: true
  }),
  descriptor("kiro", "Kiro（IDE / CLI）", "#9046FF", "Kiro IDE 1.x / CLI V3 生命周期 Hook，支持状态、工具活动和完成提醒；CLI 经典引擎使用独立 workisland-status Agent，原生审批仍在 Kiro 中处理。", {
    completion: "native", approval: "nativeOnly", question: "nativeOnly", jump: "app"
  }),
  descriptor("grok-build", "Grok Build", "#D5D8DF", "Grok Build CLI 原生生命周期 Hook，支持状态、工具活动、完成/失败/取消及原生审批等待提示；审批仍在终端确认。桌面 Grok Bot 使用单独的连接器。", {
    completion: "native", approval: "observe", question: "nativeOnly", jump: "app"
  }),
  descriptor("grok-bot", "Grok Bot", "#D5D8DF", "观察本机 Grok Bot 名册中的活动时间与待回复标记，显示工作、待处理和完成，并可回到 Grok Bot。不读取对话内容；客户端关闭不代表云端任务结束。审批仍在 Grok Bot 中处理。", {
    completion: "native", approval: "observe", question: "none", jump: "app"
  }),
  descriptor("alma", "Alma", "#6C5CE7", "Alma 文件型生命周期 Hook，写入 ~/.config/alma/hooks.json。支持会话、用户消息、工具活动和本轮完成，点击回到 Alma。连接后收到真实事件才算已验证；工具审批接管到灵动岛，也可切换为完全信任或留在 Alma。", {
    completion: "native", approval: "bridge", question: "none", jump: "app", approvalConfigurable: true
  })
]);

const DESCRIPTOR_BY_ID = new Map(CORE_AGENT_DESCRIPTORS.map((entry) => [entry.agentId, entry]));

function descriptor(agentId, label, badgeColor, description, capabilities) {
  return Object.freeze({
    agentId,
    label,
    badgeColor,
    description,
    capabilities: Object.freeze({
      liveStatus: true,
      toolActivity: true,
      completion: "none",
      approval: "none",
      question: "none",
      jump: "none",
      ...capabilities
    })
  });
}

function getAgentDescriptor(agentId) {
  return DESCRIPTOR_BY_ID.get(agentId);
}

function listCoreAgentDescriptors() {
  return CORE_AGENT_DESCRIPTORS.map((entry) => ({
    ...entry,
    capabilities: { ...entry.capabilities }
  }));
}

function validateAgentWiring({ managerIds, adapterIds }) {
  const managers = new Set(managerIds);
  const adapters = new Set(adapterIds);
  const catalogIds = new Set(CORE_AGENT_DESCRIPTORS.map((entry) => entry.agentId));
  const missingAdapters = [...managers].filter((id) => !id.startsWith("plugin:") && !adapters.has(id));
  const missingManagers = [...adapters].filter((id) => !managers.has(id));
  const missingDescriptors = [...managers].filter((id) => !id.startsWith("plugin:") && !catalogIds.has(id));
  const catalogWithoutManagers = [...catalogIds].filter((id) => !managers.has(id));
  if (missingAdapters.length || missingManagers.length || missingDescriptors.length || catalogWithoutManagers.length) {
    const details = [
      missingAdapters.length ? `manager without adapter: ${missingAdapters.join(", ")}` : "",
      missingManagers.length ? `adapter without manager: ${missingManagers.join(", ")}` : "",
      missingDescriptors.length ? `manager without descriptor: ${missingDescriptors.join(", ")}` : "",
      catalogWithoutManagers.length ? `catalog without manager: ${catalogWithoutManagers.join(", ")}` : ""
    ].filter(Boolean).join("; ");
    throw new Error(`[AgentCatalog] invalid wiring: ${details}`);
  }
}

module.exports = {
  getAgentDescriptor,
  listCoreAgentDescriptors,
  validateAgentWiring
};
