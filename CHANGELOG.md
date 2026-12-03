# WorkIsland Changelog

这里记录 WorkIsland 对用户有意义的版本变化。每个版本的安装包与完整说明以 [GitHub Releases](https://github.com/qianzhu18/workisland/releases) 为准；也可以查看[官网更新日志](https://workisland.yanglaishe.cn/changelog/)。

> **版本体系重置（2026-09-02）**：公开版本号统一归位——内测期整理为 `v0.1.0 – v0.10.0`（原 `v0.2.x` 系列与初版 `v0.1.0` 重排，各版本说明注明原版本号）；`v3.0.0 / v3.1.0 / v3.2.0` 分别平移为 `v1.0.0 / v1.1.0 / v1.2.0`；`v3.2.0-rc.1` 与整条 `v1.0.0-alpha`（Windows 试验线）已删除，Windows 支持暂停维护、欢迎社区贡献者主导适配。

## [1.6.3] - 2026-11-13

修复部分显示配置下灵动岛收起时窗口高度不是整数，导致主进程参数转换失败并弹出 JavaScript error；包含当前主分支已合并的功能。此修复由用户报错截图触发，已在本机 Electron 43.3.0 与隔离打包启动中验证，尚未在反馈用户设备上验证。

> **English summary:** Fixes a startup main-process error caused by non-integer collapsed-window geometry on some displays, and includes the latest merged main-branch features. [Full release notes](https://github.com/qianzhu18/workisland/releases/tag/v1.6.3).

## [Unreleased]

- 修复个人桌面智能体无法接入：DeepSeek Harness 桌面版的 `desktop` profile 由应用独占，系统 `pnpm add` 写不进去。现在改为在应用完全退出后，用 DeepSeek Harness.app 自带的 `dsh plugin` 安装 bridge，并把回源指到桌面客户端。应用仍在运行时会提示先完全退出，不再假装已经连上。
- 新增 Grok Bot 连接。它没有本机生命周期 Hook，连接后只观察本机名册里的活动时间、待回复标记和本地工具是否在执行，用来显示工作、待处理和完成，并可回到 Grok Bot。不读取对话内容；关掉客户端不会把仍在云端运行的任务标成完成。审批仍在 Grok Bot 里处理。

- 设置窗口不再因外部程序重复启动 WorkIsland 而自动弹到前台：此前 ChatGPT/Codex 桌面版反复误拉起 WorkIsland 时，每次都会打断当前操作弹出设置页；现在仅在命令行显式传入 `--open-settings` 时才弹出。
- 修复 ChatGPT/Codex 桌面版反复拉起 WorkIsland 导致设置窗口不断弹到前台的问题：注册给 Codex 的 MCP 命令改为自带环境变量的启动脚本，即使客户端丢失 `ELECTRON_RUN_AS_NODE` 也不会再启动完整 GUI 实例（此前每次都会触发灵动岛设置窗口弹出）。
- 修复设置窗口加载失败后显示英文界面的问题（一次 import 路径错误导致整个设置页脚本没有执行），并新增静态检查防止再次出现无法解析的渲染层 import。
- Alma 工具审批接入灵动岛：轮询 Alma 本地 handoff 审批队列，把「允许 / 始终允许」变成岛上的审批卡片，点卡片直接回复 Alma（不再需要去 Alma 里点）。设置中可切换 完全信任（自动允许）或 留在 Alma（不接管）。
- 设置中的 Kimi Code 与 Grok Build 改用各自应用图标。
- Aiden 改用其官方品牌图标。

- 修复 DeepSeek Harness 桌面客户端的 profile 识别，以及用户目录配置了其他包管理器时 bridge 安装失败的问题。修改后仍需重启正在运行的 DeepSeek Harness，收到事件后才能完成连接验证。
- 设置中的 Alma 与 DeepSeek Harness 改用各自应用图标，不再使用通用占位图。
- 新增 Alma 生命周期 Hook。在设置中连接后写入 `~/.config/alma/hooks.json`，显示会话、用户消息、工具活动和本轮完成，并可回到 Alma。默认关闭，收到真实事件后才标记已验证；审批仍在 Alma 中处理。详见 [Alma 接入说明](docs/ALMA.md)。

- macOS：可选在 Atoll 中查看 WorkIsland 的 Agent、审批、提问和任务结果。在设置中启用后，Atoll 显示实时活动，详细操作复用 WorkIsland 原生监控面板。

- 文件架支持粘贴剪贴板中的截图与图片；图片副本保存到本地，移出文件架不会删除保存的图片。

- 修复 OpenCode 与 Sara 审批卡片未显示“总是允许”的问题；仅在对应智能体支持时提供该选项。

- 优化启动期内存与空闲 CPU：Codex token 回填只读 rollout 尾部（尾部被大段输出占满时最多回溯 16 MB，仍不整份扫描），不再整份读取数百 MB 的 transcript；Codex 会话监听平时只扫最近两天目录，完整扫描降为每分钟一次；会话搜索对超大 transcript 使用头尾索引预算，避免索引重建时内存暴涨。
- 新增 Kiro IDE 1.x / CLI V3 生命周期钩子接入，显示工作状态、工具活动和本轮完成，并保留来源跳转；经典 CLI 提供独立 Agent 配置。默认关闭，收到有效事件后才标记已验证，审批仍在 Kiro 中处理。
- 新增 Grok Build CLI 原生钩子接入，支持工作状态、工具活动、完成/失败/取消与原生审批等待提示；默认关闭，避免 Claude/Cursor 兼容钩子串报。此项不代表云端 Grok Bot 已接入。

- WorkIsland 自有终端可从抓手拖到桌面，也可拖回灵动岛或点击收回；同一任务、输入和画面持续保留。关闭桌面窗口会收回终端，结束任务仍由列表确认；桌面输入时 Agent 提醒不会抢焦点。

- 终端首页新增多终端列表，可新建、切换、重命名和单独关闭；快捷命令各自在新终端执行。切换时保留后台任务、输入、历史滚动位置和 TUI 画面，退出后可重启。
- 查看内置终端时，Agent 自动提醒不切页、不抢输入，也不会因旧提醒倒计时收起终端；审批、提问和异常汇总到可展开的待处理入口，点击后才进入对应 Agent。
- macOS 可主动查找已打开的 Terminal / iTerm2 会话并回到原窗口；Terminal 会话在原应用关闭，iTerm2 可按会话关闭。首次使用受系统自动化权限控制，拒绝授权不影响内置终端。

## [1.6.2] - 2026-10-27

修复正式签名应用读取蓝牙设备时，因缺少权限说明导致系统状态助手退出的问题。打包保留蓝牙用途说明；未授权时不读取配对列表，当前音频输出仍由系统音频接口检测，电池、网络和录屏检测可继续运行。

> **English summary:** Fixes a signed-app privacy crash in native status monitoring. Packaging preserves the Bluetooth purpose string; paired-device reads require existing authorization, while current audio output and other status monitors remain available. [Full release notes](https://github.com/qianzhu18/workisland/releases/tag/v1.6.2).

## [1.6.1] - 2026-10-27

修复更新下载校验：发布文件使用纯安装包名，兼容旧版客户端；新版也兼容历史 `release/` 前缀。缺失、无法获取或未匹配的校验不再被跳过。

> **English summary:** Installer checksums now use bare filenames for older clients; new clients accept legacy directory-prefixed entries and stop on missing or unreadable verification data. Includes all [v1.6.0 features](https://github.com/qianzhu18/workisland/releases/tag/v1.6.1).

## [1.6.0] - 2026-10-26

会话搜索与回源、DeepSeek Harness 自动接入和 macOS 原生系统状态正式打包，并汇总 v1.5.1 后的内存、显示与背景修复。

### Added

- 会话搜索结果优先回到运行中的原会话，ZCode 工作区深链及办公 Agent 客户端回源（#176、#177、#179–#183）。
- DeepSeek Harness 自动发现、幂等安装、后台补装与 DSH 0.2.1 兼容（#191）。
- 顶部系统状态按钮、充电实际瓦数、音频/网络/下载/屏幕捕获状态、短暂变化提示与默认关闭的锁屏信息（#192）。

### Improved and Fixed

- Codex 固定额度保持原有周期、百分比和重置倒计时；图标本地随包提供，用量看板独立收纳，新安装默认放入“更多”（#195）。

- 流式历史索引与用量解析、串行启动回填、重复扫描合并，修复搜索渲染退出并精简资源与隐藏采样（#186–#188）。
- 改善自定义背景设置（#184）；修复主屏选择跟随设置窗口焦点（#182）。
- 系统状态提示与收起图标避让摄像头，修复进出动画跳动和内容闪回（#192）。

真实耳机切换、Wi-Fi、多屏休眠与锁定/解锁仍需更多设备验证，锁屏信息默认关闭。完整范围与限制见 [v1.6.0 中文说明](https://github.com/qianzhu18/workisland/releases/tag/v1.6.0)。

> **English summary:** Session search gains live-session-first navigation, DeepSeek Harness connects automatically, and native macOS system status joins the toolbar with camera-safe transient notices. Streaming and coalesced transcript work reduce memory spikes; search, custom backgrounds and display selection are fixed. Hardware-specific audio/network/sleep/lock validation remains limited; lock-screen information is off by default. [Full release notes](https://github.com/qianzhu18/workisland/releases/tag/v1.6.0).

## [1.5.1] - 2026-09-16

紧急修复版本：修复 v1.5.0 中岛悬浮窗完全不可见的 P0 渲染层启动崩溃。

### Fixed

- **岛悬浮窗不可见（P0）**：v1.5.0 的会话搜索 UI 引入了与渲染层模块实际导出不匹配的具名导入，ESM 模块图加载即抛 SyntaxError，island 的 React 永不挂载——窗口存在但内容全透明，用户视角为悬浮窗彻底消失。一行修复，本机截屏与控制台日志实锤验证。

> **English summary:** Emergency fix — v1.5.0's session search UI used a named import that does not exist in the island renderer module graph, throwing a SyntaxError on load so React never mounted and the floating island rendered fully transparent (appeared missing). One-line fix, verified on device.

## [1.5.0] - 2026-09-10

「远程、随手清理与办公 Agent」版本：SSH 远程升级为独立设置页并由 WorkIsland 主动管理隧道，会话清理进岛工具栏，办公 Agent（千问办公 / DuMate）上岛并可被跨会话搜索，同时修复刘海屏工具栏遮挡。

### Added

- **会话搜索索引器（M1）**（#115/#120）：本地增量索引五家 Agent 的历史会话用户提问与项目路径——Claude Code、Codex、ZCode、千问办公（Qoder CLI）、OpenCode/DuMate（含百度搭子内嵌运行时）；纯本地 SQLite 索引，不上传任何内容；跨端搜索 UI 与 ⌘K 跳转在下一版本接线。

- **办公 Agent 上岛**（#158/#159）：千问办公（Qoder CLI，含千问办公内置 qoderclicn）与 DuMate（百度搭子）接入会话状态、审批与完成提醒；设置页 Agents 列表将办公 Agent 提前排到前列，并按「在用优先」浮动排序（已验证连接的 Agent 永远在最上面）。
- **SSH 远程独立设置页**（#150，issue #116）：设置新增「SSH 远程」页——从 `~/.ssh/config` 发现主机（筛选/重新扫描/一键添加）、手动添加表单、主机接入与隧道状态、复制接入命令、重连隧道与撤销。隧道改由 WorkIsland 从 Mac 主动 `ssh -R` 建立并守护（指数退避重连），**Mac 不再需要开启「远程登录」**；observe-only 边界不变：只回传运行状态，不回传提示词、代码或路径。接入指南升级 v1.1（docs/REMOTE_ONBOARDING.md）。
- **会话清理进工具栏**（#147/#149，issue #139）：岛工具栏新增「清理会话」操作，一键结束全部可见会话卡片；设置提供显示开关。

### Added

- **贴边（dock）可选附件回归**（#36，社区贡献 by @skye46126-dotcom）：岛可贴边停靠为可选附件形态（默认关闭），不再抢占刘海区域（修复 #44 的原始冲突）。

### Fixed

- **连接即启用事件开关**（#169）：修复 uninstallAllHooks 留下的显式关闭会让新连接的 Agent（实测 qoder/dumate）永远不上岛的问题——安装成功即自动启用该 Agent 的事件开关。
- **刘海屏工具栏遮挡**（#152，issue #151）：工具栏刘海禁区两侧各加 8px 安全边距——13/14 寸 MacBook 原生屏上边缘图标（如清理会话）不再被刘海物理遮挡；外接屏与无刘海屏行为不变。
- **应用内更新传输韧性**（#154）：GitHub Release 大文件下载遇到短暂断网或 CDN 波动时，最多重试三次；流中断后从已写入字节续传，CDN 忽略或拒绝断点时安全地从头下载。每次下载仍须通过 SHA-256 校验才允许安装，不再直接向用户显示底层 `fetch failed`。

> **English summary:** Session search indexer M1 (#115/#120) incrementally indexes user prompts and project paths across five agents — Claude Code, Codex, ZCode, Qoder CLI (千问办公) and OpenCode/DuMate — fully local, nothing uploaded; office agents Qoder CLI and DuMate come to the Island with session status, approvals and completion alerts (#158/#159), promoted to the top of the Settings agents list which now floats in-use agents first. Dedicated "SSH Remote" settings page (#150) — discover hosts from `~/.ssh/config` with filtering and one-click add, WorkIsland-managed reverse tunnels (no Mac Remote Login required), copyable setup commands and per-host tunnel status, observe-only boundaries unchanged; session cleanup moves into the island toolbar with a settings toggle (#147/#149); 8px camera-zone safety margin so toolbar icons are no longer occluded by the notch on 13"/14" MacBook displays (#152); interrupted GitHub Release downloads retry and resume with HTTP Range while retaining SHA-256 verification (#154).

## [1.4.0] - 2026-09-07

「覆盖与留存」第一阶段收口版本：把安静时段、Plan 确认卡 Markdown 渲染、本地开发者 API、用量发现通道、远程接入（observe-only 第一阶段）与全应用中英双语六项已验证能力正式发出，并首次公开闲置性能实测数据。

### Added

- **安静时段与锁屏静音**（#95）：设置 → 声音可配置勿扰时段（如 22:00 → 08:00，支持跨午夜），时段内不播放任务提示音；macOS 锁屏期间同样静音；两项独立开关。手机推送（Bark）刻意不受抑制——安静时段用户不在电脑前，推送正是通知出口。
- **Plan 确认卡 Markdown 渲染**（#92）：Plan 确认文本按 Markdown 渲染（标题、列表、代码块，复用岛上既有渲染样式），默认折叠至固定高度、可一键展开全文；不新增依赖与 IPC 通道。
- **本地开发者 API**（#93）：设置 → 关于可开启只读状态端点 `127.0.0.1:9938/api/status`，返回会话状态 JSON（id / Agent / phase / 时间戳 + 版本）；默认关闭，可选 Bearer 令牌鉴权；响应不含 prompt、路径或会话内容。详见 [DEVELOPER_API.md](docs/DEVELOPER_API.md)。
- **用量发现通道（首批）**（#94）：zcode / opencode / claude 三个客户端的 token 用量改为主动从各客户端本地会话数据发现并入账，不再依赖 Hook 携带 `transcript_path`；此前这些客户端会话能上岛但用量不入账。剩余适配器在 issue #90 跟踪。
- **全应用中英双语**（#110）：新增跟随系统、简体中文与 English 三种语言偏好；设置页切换后灵动岛、设置、欢迎页、桌宠、原生菜单/对话框和可见诊断原地同步刷新，不重启窗口、不丢失终端或工作台状态。801 组词条和占位符由 CI 守卫校验。
- **性能实测数据公开**（#108）：Apple M4 · v1.3.0 实测闲置 CPU 中位 2.9%（达标 < 3%，贴线）、内存 top 口径 535 MB / RSS 341 MB；方法与原始采样见 [PERFORMANCE.md](docs/PERFORMANCE.md)，`scripts/perf-idle-benchmark.mjs` 可复现，README 增加展示位。

- **远程接入 observe-only 第一阶段**（#116，ADR-0005）：设置 → Agents → 远程主机生成一次性配对令牌后，远程机器上的 AI 助手按内置指南（[REMOTE_ONBOARDING.md](docs/REMOTE_ONBOARDING.md)）自助建立 SSH 隧道，远程 Agent 会话状态（运行中 / 等待审批 / 完成 / 失败）实时上岛并按主机分组；只回传状态，不回传提示词、代码或路径，入口白名单强制剥离内容字段；本机仅新增 `127.0.0.1:7878` loopback 监听，令牌可随时撤销；tmux attach 等交互式能力属二期另裁。

> **English summary:** Quiet Hours and lock-screen mute for local alert sounds, with Bark push deliberately unsuppressed (#95); Plan confirmations now render as collapsible Markdown (#92); opt-in read-only local Developer API at `127.0.0.1:9938/api/status` with Bearer auth, off by default (#93); usage discovery covers zcode / opencode / claude without relying on `transcript_path` (#94); full Chinese/English localization (#110) with system-language detection, live switching and 801 catalog pairs guarded in CI; published idle-performance benchmarks — 2.9% median idle CPU, reproducible via `scripts/perf-idle-benchmark.mjs` (#108); phase 1 of observe-only remote access (#116) — pair a remote machine with a one-time token and stream its agent session status to the Island over a user-managed SSH tunnel, grouped by host, status only with content fields dropped at the entry, interactive attach deferred.

## [1.3.0] - 2026-09-05

公测收口版本：Agent 自检自修、应用内反馈与新手引导就位，并修复更新提示与定位跳转两处关键体验问题。

### Added

- **Agent Doctor 一键检测**：设置 → 本地 Agent 页「一键检测」扫描全部 Agent 的 Hook 健康，输出结构化状态（正常 / 未安装 / 未运行 / 待修复），汇总条「X 个 Agent · Y 正常 · Z 待修复 · W 未安装」，待修复卡片显示橙色角标与具体原因。
- **Agent Doctor 一键修复**：待修复卡片「修复」按钮与「一键修复全部」；修复走既有安装路径（自动备份原配置），修完自动复扫并留痕（修复前后问题清单 + 时间戳）；启动时自动体检并自愈可修复状态（设置可关）。
- 「移除全部 Hook」增加二次确认。
- **应用内反馈通道**：设置新增「一键吐槽」入口，自动附带版本与 Agent 状态预填 GitHub issue，一句话也能提（#86）。
- **首次启动引导**：尚未接入任何 Agent 时，灵动岛不再显示空白列表，改为分步接入引导（#87）。
- **Bark 手机推送**：设置 → 手机推送（Bark）可配置把审批、提问、完成、失败四类事件推送到 iPhone；默认关闭，只推送事件类型与 Agent 名，不含会话内容（#89）。
- **会话回顾**：岛收起期间发生的事件折叠为摘要，展开即可快速回顾错过了什么（#91）。

### Fixed

- 修复升级箭头在应用重启后消失的问题：24 小时检测去重命中缓存时也会向岛端推送状态，箭头直接由缓存的版本信息恢复，不再等下一次真检测（#98、#101）。
- 修复会话定位跳转精度：Agent 在 tmux 中运行时，跳转先选中对应 tmux pane、再把宿主窗口带到前台；在 VS Code 等宿主里运行的 Codex 不再被误当成独立应用窗口，回源与提醒抑制都按真实宿主计算（#99、#100）。
- 修复工具箱图标点击不稳定的问题：拖拽排序需要越过明确的指针移动阈值才触发，轻点不再被误判（#88）。
- Windows 版不再提示更新到 macOS DMG 安装包：应用内更新检测已按平台门控（#96、#97）。

## [1.2.0] - 2026-09-02

原 `v3.2.0` 的稳定化版本：合并其后累积的修复，并重新构建使应用内版本号与 1.x 对齐（原 3.x 安装包无需强制更新，建议重装以对齐版本体系）。

### Added（继承自 3.2.0 后合入）

- MCP 产品助手：设置 → MCP 开启本地 MCP 服务并一键连接 Codex，可询问灵动岛功能、查询当前任务状态、诊断模块问题；只开放脱敏工具，开关关闭后立即失效。
- 3.2.0 全部功能（应用内更新闭环、外观模板系统、岛屿背景等）见 [v1.2.0 Release 说明](https://github.com/qianzhu18/workisland/releases/tag/v1.2.0)。

### Fixed

- 修复 ZCode（≥3.10）始终无法连接的问题：新版 ZCode 只执行项目级 Hook，不再读取用户级 `~/.zcode/cli/config.json`。Hook 现在会同步写入最近活跃会话所在项目（git 根目录）的 `.zcode/config.json`（与项目内 MCP 等既有配置合并、互不覆盖），卸载时一并清理；用户级配置仍保留以兼容旧版 ZCode。
- 修复 Windows CI 上 3 个既有单测失败（为后续社区 Windows 适配保留绿色基线）。

## [1.1.0] - 2026-09-01

原 `v3.1.0` 平移（同一构建）。更新说明以 [Release 页](https://github.com/qianzhu18/workisland/releases/tag/v1.1.0)为准。

## [1.0.0] - 2026-08-23

原 `v3.0.0` 平移（同一构建）。更新说明以 [Release 页](https://github.com/qianzhu18/workisland/releases/tag/v1.0.0)为准。


## [3.2.0] - 2026-09-01

### Added

- 应用内更新闭环：灵动岛顶部的 Codex 额度格子右侧新增版本升级入口，点击可查看新版本、下载与当前芯片匹配的官方安装包（含进度与 SHA-256 校验），并在本机完成安装后自动重启；安装失败自动回退为打开镜像手动拖拽。「设置 → 关于 → 更新」提供同一闭环。
- 更新入口按芯片架构选择安装包：Apple Silicon 下载 `*arm64.dmg`，Intel 芯片下载 `*x64.dmg`；发布流水线同时产出 Apple Silicon 与 Intel 安装包，新增 Intel Mac 兼容性真值表（docs/COMPATIBILITY.md）。
- 新增外观模板系统：官方小宇（守岛人）成为可恢复的默认模板 `builtin:workisland-xiaoyu`；五个会话状态 SVG 在运行时从校验过的模板包加载，损坏时自动回退官方包；模板含清单/哈希校验、SVG 安检、事务化安装与模块级恢复。
- 新增 `workisland-cli template` 命令组：`list` / `inspect` / `preview` / `apply` / `reset` / `validate` / `export` / `skill install` / `download` / `publish`，支持 GitHub 静态目录下载（域名白名单 + 双重哈希校验）与经 `gh` 的显式 `--confirm` 发布。
- 随附 `workisland-template` Agent Skill，提供“检查 → 预览 → 用户确认 → 应用”的模板换装流程，可一键安装到本机 Codex。
- 设置 → 外观新增「外观模板」区块，不使用 Agent 也能完成模板选择与恢复。
- 新增本机 AI 自定义接口：Agent 可通过随附的 `workisland-cli` 修改灵动岛背景（纯色 / 渐变 / 背景图，含透明度与压暗遮罩），并安装、切换桌宠精灵图；全程只走本地 Unix socket，不开放网络端口。
- 设置 → 外观新增「岛屿背景」：预设主题、自定义颜色、透明度与一键重置；AI 写入的外观同样可见、可改。
- 过亮背景会自动压暗以保证浅色文字可读；精灵图安装前强制几何校验（Codex V2 1536×2288 / Orca v1 1024×896）。

### Fixed

- 修复灵动岛弹窗透明区域拦截点击、影响下方应用操作的问题。
- 修复终端工作台交互场景下控制键（如 Ctrl+C）被弹层抢占的问题。

## [1.0.0-alpha.5] - 2026-08-30

### Added

- Windows Alpha 5 同步 v3.1 工作台：接入 Windows 系统媒体会话（GSMTC）、PowerShell 终端、性能进程浏览、Shelf 文件架、私有剪贴板历史、媒体来源图标、Echo 动作与 Codex 生命周期声音。
- Windows 媒体工作台支持系统播放控制、进度、封面与在线歌词；Shelf 支持打开、定位、预览和复制文件路径。
- 新增用量洞察面板：工具箱第五个模块，采集并聚合 Claude 与 Codex 会话的实际 token 用量，基于 LiteLLM 价格数据（带离线缓存）估算费用，支持会话级洞察；统计保留 90 天并记录所用模型。
- 工具箱的工具模块支持拖拽排序，顺序持久化保存在设置中。

### Fixed

- 修复 macOS 路径、Shell、进程采样和媒体适配器假设阻止 Windows 工作台启动的问题。
- 修复窄分屏(左右 Split View)布局下审批按钮被挤压、文字无法阅读的问题。
- 修复 Windows 批处理脚本按注入平台正确引用路径、含空格路径失效的问题。

## [3.1.0] - 2026-08-28

### Added

- 媒体工作台新增自适应同步歌词和专辑封面动效，让播放状态更容易被一眼理解。
- 新增 Shelf 文件架、私有剪贴板历史和持久化 Terminal 工作区，常用工具可以围绕当前工作流快速展开。
- 新增性能进程浏览与媒体来源应用图标。
- Echo 桌宠新增空闲情绪轮换、状态转场动作、点击反馈和视线跟随。
- Codex 转录事件补齐开始、完成和错误声音，并对 Hook 与转录双通道做去重。

### Changed

- 统一工具箱的展开、收起和导航生命周期，减少工作台交互状态不一致。
- 公开文档与官网增加更新日志入口，后续版本变化集中在这里维护。

### Fixed

- 修复点击 Shelf 文件后整座 Island 可能卡死的问题。
- 修复媒体来源应用图标未按声明资源加载的问题。

## [3.0.0] - 2026-08-24

首个公开稳定版：完善多 Agent 会话状态、审批/提问与回源体验；加入本地优先的遥测披露与关闭入口、用户手册、更新检查和公开 macOS DMG 分发。

## [0.3.0-beta.1] - 2026-08-18

首轮 macOS Pilot Beta，验证安装、Agent 连接、任务状态、回源和反馈闭环。

[3.2.0]: https://github.com/qianzhu18/workisland/releases/tag/v3.2.0
[1.0.0-alpha.5]: https://github.com/qianzhu18/workisland/releases/tag/v1.0.0-alpha.5
[3.1.0]: https://github.com/qianzhu18/workisland/releases/tag/v3.1.0
[3.0.0]: https://github.com/qianzhu18/workisland/releases/tag/v3.0.0
[0.3.0-beta.1]: https://github.com/qianzhu18/workisland/releases/tag/v0.3.0-beta.1
