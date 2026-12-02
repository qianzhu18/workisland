const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const scenes = {
  overview: {
    caption: "真实运行界面：多个任务同时推进，状态一眼扫完。",
    image: "assets/demo/overview.png?v=20261022-recovery",
    alt: "真实 WorkIsland 总览界面：三个 Claude Code 任务在后台运行",
    duration: 4300
  },
  approval: {
    caption: "真实审批界面：文件差异、拒绝与允许操作一起出现。",
    image: "assets/demo/approval.png?v=20261022-recovery",
    alt: "真实 WorkIsland 审批界面：允许或拒绝一次文件写入",
    duration: 5300
  },
  ask: {
    caption: "真实提问界面：在 Island 里选择答案，不必回到终端找问题。",
    image: "assets/demo/question.png?v=20261022-recovery",
    alt: "真实 WorkIsland 提问界面：选择首页行动按钮文案",
    duration: 5300
  },
  jump: {
    caption: "真实完成状态：会话保留 Ghostty 回源标记，点击即可回到原上下文。",
    image: "assets/demo/jump.png?v=20261022-recovery",
    alt: "真实 WorkIsland 完成界面：任务完成并标记 Ghostty 回源目标",
    duration: 4600
  }
};

const sceneNames = Object.keys(scenes);
const notch = document.querySelector(".vi-notch");
const sceneCaption = document.querySelector("[data-scene-caption]");
const realDemoImage = document.querySelector("[data-real-demo-image]");
let activeScene = "overview";
let sceneTimer;

function activateScene(name, { schedule = true } = {}) {
  const next = scenes[name] ? name : "overview";
  activeScene = next;

  if (notch) notch.dataset.scene = next;
  document.querySelectorAll("[data-scene-panel]").forEach((panel) => {
    panel.classList.toggle("vi-scene-on", panel.dataset.scenePanel === next);
  });
  document.querySelectorAll(".vi-scene-pill").forEach((control) => {
    const isActive = control.dataset.scene === next;
    control.classList.toggle("vi-scene-active", isActive);
    control.classList.toggle("vi-tl-active", isActive && schedule && !prefersReducedMotion);
    control.setAttribute("aria-selected", String(isActive));
  });
  if (sceneCaption) sceneCaption.textContent = scenes[next].caption;
  if (realDemoImage && realDemoImage.dataset.demoScene !== next) {
    realDemoImage.dataset.demoScene = next;
    realDemoImage.classList.add("vi-demo-swapping");
    realDemoImage.src = scenes[next].image;
    realDemoImage.alt = scenes[next].alt;
    realDemoImage.addEventListener("load", () => {
      realDemoImage.classList.remove("vi-demo-swapping");
    }, { once: true });
  }

  window.clearTimeout(sceneTimer);
  if (!schedule || prefersReducedMotion) return;
  sceneTimer = window.setTimeout(() => {
    const currentIndex = sceneNames.indexOf(activeScene);
    activateScene(sceneNames[(currentIndex + 1) % sceneNames.length]);
  }, scenes[next].duration);
}

document.querySelectorAll(".vi-scene-pill").forEach((button) => {
  button.addEventListener("click", () => activateScene(button.dataset.scene));
});

const demo = document.querySelector(".vi-demo-section");
if (demo) {
  demo.addEventListener("mouseenter", () => window.clearTimeout(sceneTimer));
  demo.addEventListener("mouseleave", () => activateScene(activeScene));
  demo.addEventListener("focusin", () => window.clearTimeout(sceneTimer));
  demo.addEventListener("focusout", () => activateScene(activeScene));
}

const revealObserver = "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("vi-revealed");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: .13 })
  : null;

document.querySelectorAll(".vi-reveal").forEach((element) => {
  if (revealObserver) revealObserver.observe(element);
  else element.classList.add("vi-revealed");
});

const nav = document.querySelector(".vi-nav");
const updateNav = () => nav?.classList.toggle("scrolled", window.scrollY > 20);
window.addEventListener("scroll", updateNav, { passive: true });
updateNav();

document.addEventListener("visibilitychange", () => {
  if (document.hidden) window.clearTimeout(sceneTimer);
  else activateScene(activeScene);
});

activateScene("overview");

// 事件埋点：下载转化与 GitHub 外链点击。
// 2026-10-30：Umami 已从页面移除（原统计主机不可用），此前 trackEvent 只调用 window.umami，
// 导致 download_click / github_click 自移除后从未上报。现改为主用 Clarity 自定义事件。
// 统计脚本均未加载时静默跳过，不影响站点功能。
function trackEvent(name, data) {
  try { window.clarity?.("event", name); } catch { /* 统计失败不影响站点 */ }
  try { window.umami?.track(name, data); } catch { /* 兼容：Umami 恢复后自动生效 */ }
}
document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a");
  if (!link) return;
  if (link.hasAttribute("data-download-link")) trackEvent("download_click", { to: link.href });
  else if ((link.href || "").startsWith("https://github.com/")) trackEvent("github_click", { to: link.href });
});
