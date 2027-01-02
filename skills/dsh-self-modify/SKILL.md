---
name: dsh-self-modify
description: Use when changing DeepSeek Harness code, an out-of-tree plugin linked into a live profile, or the live DSH profile, or when activating/reloading/rolling out DSH changes via `kernel_update`; first determine risk and whether the running process depends on those files, then choose the lightest safe verification and activation tier. Also use when the user says 改自己 / 自我修改 / 改正在跑的这个 web / 别把 web 改崩 / 热更新 / 热重载 / 蓝绿滚动 / 生效改动 / 开新 worktree 新实例验证 / self-modify the harness.
---

# 修改与热更新 DSH 自身

先确认事实与影响范围，再在**“丝滑热更 ↔ 隔离安全”**之间选最合适的验证与生效路径。热更新与蓝绿滚动让**生效成本大幅下降**，但不能拿它替代高风险改动的隔离冷启验证。

## 本机 live 与测试部署架构

- **多实例目录**：建议按 `<dsh-root>/engines/<ver>` 存放引擎源码、`<dsh-root>/plugins/<name>/<ver>` 存放外置插件、`<dsh-root>/instances/<inst>/{engine,home}` 存放独立实例与 `DSH_HOME`。
- **生产通道（live 双代际零断线网关）**：由 `extensions/gateway/gateway.mjs` 守在对外网关端口（按需经反向代理暴露至 `$DSH_PUBLIC_URL`），内部代际进程动态监听临时 loopback 端口，并运行实时 **Activation Slot + 主动扫盘 HMR + 内核控制台（`@local/dsh-kernel-console`）**。
- **外置插件挂载差异（`link:` vs `file:`）**：
  - `link:` 插件（如 `dsh-context-os`、`@local/dsh-kernel-console` 等）直接指向源码仓产物，`pnpm build` 后 `kernel_update(action="probe")` 立刻可见，可原地热生效。
  - `file:` 插件（如 `dsh-acp-adapter`；**切勿改为 `link:`**，避免带入其 dev `node_modules` 里的 `@deepseek-ai/*` 引发双 Cordis 实例冲突）在 `pnpm build` 后需先刷新 profile `pnpm install`（或同步 `file:` 硬链脚本）把新构建同步进 `node_modules`，再探测/生效。
- **隔离测试通道**：高风险/破坏性改动优先在独立测试实例或临时 `DSH_HOME`（`--port 0`）上冷启验证，不直接触碰线上实例。

> 以上是本机架构线索，不自动等同于当前会话就在 live 进程内；动手前仍按本次改动范围核对实际 checkout、进程与模块解析路径，但不为已确认的低风险展示改动机械铺开全套环境巡检。

## 生效阶梯（由轻到重，优先用最轻的）

代码改完并通过对应验证后，按改动实际触及的层次选择**最轻**的生效方式（默认工具为 `kernel_update`，策略在内核控制台顶部 ⚙️ 齿轮菜单配置，默认对 Agent 开放）：

1. **插件运行时配置 / 单条 profile 配置（进程内热更，不滚代）**：
   - 改插件自身业务配置（如生图站、模型、参数）：优先走**插件自带的运行时设置接口 / 设置面板**（例如图片插件的 `POST /__dsh_images/settings`），直接写动态配置并刷新内存，秒生效且不把参数写死进 `cordis.patch.yml`。
   - 确需修改 profile 中单条插件配置时：优先走 **Config Editor**（前端设置页或 `configEditor` 服务），它在校验后于当前进程内通过 `reconcileProfilePatches()` 原地重载该条目，无需蓝绿滚动（前提是不要先手改脏 `cordis.patch.yml`）。
2. **纯前端静态 / Client-only 插件**（如直接读盘的 `client.js` 或已重建的客户端静态包，不涉及后端）：改完/构建后刷新浏览器页面即可生效，无需动后端。
3. **已有插件原地热重载 / 插槽热切（日常首选，不断旧会话）**：
   - 先完成目标构建（`file:` 插件同步 `node_modules`）；
   - 调 `kernel_update(action="probe")` 主动扫盘（~40ms，不依赖文件监听）；
   - 调 `kernel_update(action="preview")` 确认影响范围与是否触及底层核心；
   - 调 `kernel_update(action="apply", planId=..., selectedChangeIds=[...])` **只生效自己改的那几个模块**（文件修订类变更绑定 `preview` 返回的 `planId` 与精确变更 ID；若文件发生二次漂移会自动拒绝，重新 `probe → preview` 即可）。受 Activation Slot 保护的服务会零重启保活下游，普通插件只原地重载自身及强下游，旧会话不断线。
   - **自重载特性**：通过 `kernel_update` 原地热重载 `dsh-kernel-console` 自身时，那一次 `apply` 工具调用会因插件重启而短暂回报 `aborted`，但重载已在进程内完成——复核 `kernel_update(action="status")` 或 `GET /api/dsh-kernel-console.session` 确认 `pendingChanges` 清零即可，不要误判失败去重试或重启服务。
   - 若策略关闭了 Agent 权限，提示用户到内核控制台顶部 ⚙️ 打开或手动点「应用变更」。
4. **蓝绿滚动（拉起新代际进程，零断连，仅在确需新进程时使用）**：
   - 仅在 `status`/`preview` 提示**改动触及底层核心**、**当前进程存在启动失败模块**、**跨代混合重载（`mixed-generation-reload`）**、或**结构性 profile 变更（增删 Bundle 成员、改启动编排，或已手改 `cordis.patch.yml` 致盘上与内存偏离）**时使用；**不要为了改单条插件配置就手改 `cordis.patch.yml` 再拉蓝绿滚动**。
   - 调 `kernel_update(action="rollout")` 由双代际网关拉起新代际承接新会话，旧代际进入排空并保留 **30 分钟宽限期**，不打断正在进行的旧回合；刷新页面即切入新代际。
5. **整机服务重启（如 `systemctl restart <dsh-service>`，最后手段，须用户明确授权）**：
   - 仅当修改了 `gateway.mjs` 自身、服务管理器 unit / drop-in / 环境变量配置、或双代际网关本身故障时才需要；它会断开全站连接。会话中已有的适用授权持续有效；若当前会话由该服务承载，先做好交接再执行。

## 验证分级：把四类动作拆开评估

把工作拆成**源代码编辑、构建产物重建、profile/package/node_modules 事务、运行时激活**四类分别评估，不把代码提交当成激活授权，也不以“热切/重启后看看”替代检查：

- **低风险改动**（已有插件的 Client 展示/文案/样式调整，或包身份、导出与 Bundle 成员不变、不涉及启动/协议/集成的常规插件修改）：可在目标工作树直接编辑，做便宜的静态检查（`node --check` / typecheck）、针对性单测或人工观察，再走生效阶梯 1–2。用户明确要求不建 worktree 或不跑测试时遵守，未验证项如实标明。
- **高风险改动**（改引擎核心启动链路、首次安装/增删 Bundle 插件、手改 `package.json`/lockfile/`cordis.yml`、协议或运行时集成改动）：必须先利用独立测试实例或临时 `DSH_HOME`（`--port 0`）冷启验证，不得直接污染 live `DSH_HOME`。涉及浏览器启动/bundle 加载/协议风险时，以探针实例的真浏览器加载验证为闸门（`scripts/verify-web.mjs`：页面 ready、目标 bundle 恰好一次、无 pageerror/console error）。通过后再落到 live 并走生效阶梯 2–3。
- **profile 一致性**：保持 `package.json`、lockfile、`node_modules` 和 `cordis.yml` 一致；CLI 即使是 `--help` 也可能写配置，调用后核对 diff 与解析状态。

## 常见误区（反方案墓碑）

- **把 `systemctl restart` 当常规热更新**：旧习惯里“改完就重启服务”最省脑子，但双代际网关上线后它成了唯一会硬掐全站会话的重锤。除非改了 `gateway.mjs`、systemd 配置或环境变量，否则一律走 `kernel_update` 的 `apply` 或 `rollout`。
- **为了改单条插件配置就手改 `cordis.patch.yml` + 蓝绿滚动**：在 `confirmBeforeApply: true` 下，手改 `cordis.patch.yml` 会被 HMR 确认模式当成启动输入（`probe` 扫不到，且盘上补丁偏离内存 Include 后 Config Editor 也会拒绝编辑），白白把一次轻量配置切换逼成整代蓝绿滚动。能走插件自带运行时设置 API 的不要写死进 `cordis.patch.yml`；确需改单条 profile 配置优先走 Config Editor 原地 `reconcileProfilePatches()` 生效。
- **不传 `planId` / `selectedChangeIds` 盲目全量 `apply`**：新内核下文件修订类变更必须绑定 `preview` 返回的 `planId` 与精确 `selectedChangeIds` 才允许提交；文件发生二次漂移时旧计划会自动拒绝，重新 `probe → preview` 即可，绝不夹带同仓或其它会话改到一半的代码。
- **以为“有蓝绿滚动就不用隔离验证了”**：蓝绿滚动确实不会立刻打死旧代际，但它读取的是整份 live 部署，仍会把坏的 `package.json`/Bundle 写进 live profile，留下半安装脏态。凡动到 profile 成员或引擎启动链，先隔离冷启、后落盘滚动。
- **把“确认模式挡住了自动重组”当成“随便改 live 文件零风险”**：在 `hmr.confirmBeforeApply: true` 下，改 `cordis.patch.yml` / `package.json` 只记录通知，不再自动重组；**但仍有两个边界**：(1) 旧代际或开发模式（`confirmBeforeApply: false`）下仍可能即时重组；(2) 内容摘要只覆盖已发现并纳入计划的文件，尚未首次执行的延迟动态 `import()` 与直接读盘的静态产物仍可能看到 live 路径上的新内容。因此动 live profile 或 linked 产物前仍需确保依赖一致并保留备份。
- **把本属于 Agent 预设（preset）的工具只挂到顶层 `bundles`**：Web App 宿主面已禁用部分每会话工具，实际挂载在具体 preset（如 `preset-standard` / `preset-ptc` / `preset-cordis`）的 `config.plugins` 里，而 `preset-minimal` 等刻意不挂完整文件工具。只走顶层 Bundle 既可能被预设自带插件遮蔽，又会把工具误漏进精简预设；替换这类工具时先用 `dsh web --dump-config` 核对合成树，按预设显式挂入。

## 交付回报

完成时报告：实际环境与风险判断、修改的文件与行为、实际运行的验证命令及结果、激活方式与当前状态（如已进程内热切 / 已蓝绿滚动到 Gen #N / 仅落盘待激活）、未人工验证项与剩余风险。只提交任务范围内的文件，不输出凭据。
