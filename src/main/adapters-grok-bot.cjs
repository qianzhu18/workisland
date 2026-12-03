"use strict";

const ACK = { type: "acknowledged" };

class GrokBotAdapter {
  agentId = "grok-bot";

  handleHook(clientId, payload, ctx) {
    const sessionId = payload.session_id || payload.sessionId;
    if (!sessionId) {
      ctx.sendResponse(clientId, ACK);
      return;
    }
    const now = Date.now();
    const tool = this.agentId;
    ctx.updateJumpTarget?.(sessionId, tool, { terminal_app: "Grok Bot" });
    const event = payload.hook_event_name || payload.hookEventName;
    if (event === "SessionStart" || event === "UserPromptSubmit") {
      const prompt = typeof payload.prompt === "string" ? payload.prompt.slice(0, 120) : undefined;
      ctx.emitEvent({
        type: "sessionStarted",
        sessionId,
        tool,
        timestamp: now,
        title: "Grok Bot",
        ...(prompt ? { latestUserPrompt: prompt } : {})
      });
      if (event === "UserPromptSubmit") {
        ctx.emitEvent({ type: "activityUpdated", sessionId, tool, timestamp: now, activity: "Working", latestUserPrompt: prompt });
      }
    }
    ctx.sendResponse(clientId, ACK);
  }
}

module.exports = { GrokBotAdapter };
