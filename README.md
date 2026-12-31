# dsh-index

DeepSeek Harness（DSH）增强集成版与插件生态索引仓，和通用大脑仓 **[sch246/agent-skills](https://github.com/sch246/agent-skills)** 配套使用：

- **脑子（跨宿主通用 Prompt & Skill）**：[sch246/agent-skills](https://github.com/sch246/agent-skills) —— 收录日常实战精简版 `AGENTS.compact.md`、完整版 `AGENTS.md`、猫娘温度片段 `love.md`、真实对话原矿与五大核心 Skill（`rising-sea` / `catnest` / `ui-craft` / `write-a-skill` / `agent-era-common-sense`）。
- **身体（DSH 核心 Fork + 插件分层 + 模板 + DSH 专属 Skill）**：本仓 `sch246/dsh-index`。
- **推荐外部通用工程 Skill**：[mattpocock/skills](https://github.com/mattpocock/skills)（`grill-me`、`tdd`、`improve-codebase-architecture` 等）。

---

## 一、核心本体（所有宿主 Patch 统一收口）

不再分发零散 `.patch` 文件——右侧栏、文件拖拽/资源链接、ContextOS 宿主接缝、工作区会话头按需加载、蓝绿双代网关与 Cordis Activation Slot 热更新（含内置扩展 `@local/dsh-kernel-console`）全部已集成在个人 Fork：

| 项目 | 仓库 | 推荐分支 / Tag | 说明 |
|---|---|---|---|
| **DSH Core Fork** | [sch246/deepseek-harness](https://github.com/sch246/deepseek-harness) | `release/0.2.2-rc.5-sch246` / `v0.2.2-rc.5-sch246.3` | 基于官方 `dsh-v0.2.2-rc.5`，内置全部宿主接缝、蓝绿双代热更新、共享主目录定时防重与 `kernel_eval` |

---

## 二、插件分层清单

完整机器可读清单见 [`manifest.json`](manifest.json)。建议按档位按需装配，不建议一上来全开。

### L1 · 推荐默认工作台（稳定、日常提升最大）

| 插件 | 来源 | 分支 / 版本 | 安装方式 | 作用 |
|---|---|---|---|---|
| **右侧栏平台** | [sch246/dsh-right-sidebar](https://github.com/sch246/dsh-right-sidebar) | `main` | `link:` | 右侧停靠栏与内置面板容器 |
| **文件工作台与预览套件** | [sch246/dsh-file-viewer](https://github.com/sch246/dsh-file-viewer) | `main` | `link:` | 文件阅读/编辑、语法高亮、HTML/Markdown 实时预览 |
| **文件浏览器** | [sch246/dsh-file-manager](https://github.com/sch246/dsh-file-manager) | `main` | `link:` | 工作区目录浏览 |
| **文件拖拽** | [sch246/dsh-file-drop](https://github.com/sch246/dsh-file-drop) | `main` | `link:` | 原生文件拖放区域 |
| **资源链接** | [sch246/dsh-resource-links](https://github.com/sch246/dsh-resource-links) | `main` | `link:` | 本地路径链接与打开策略（`@dsh-external/dsh-user-files`） |
| **回复模型提示** | [sch246/dsh-reply-model-hint](https://github.com/sch246/dsh-reply-model-hint) | `main` | `link:` | 在消息上标注实际回复模型 |
| **ContextOS & 节点树** | [sch246/dsh-context-os](https://github.com/sch246/dsh-context-os) | `main` | `link:` | 可编辑/可分组压缩/可分叉的上下文操作系统（含 `dsh-context-plugin` 与 `dsh-workspace-node-tree`） |
| **Prompt Profiles** | [sch246/dsh-prompt-profiles](https://github.com/sch246/dsh-prompt-profiles)（fork） | `dsh-0.2.2-rc5` | `link:` | 可组合的系统提示词片段（放 `love.md` 等特别顺手） |
| **状态栏增强** | [sch246/dsh-status-bar-plus](https://github.com/sch246/dsh-status-bar-plus) | `main` | `link:` | 自研全能底栏：原生会话统计 + ACP 缓存命中/模型识别 + 双进度条燃速节拍栏（替代旧 `dsh-status-bar` fork） |
| **表情包斗图** | [sch246/dsh-meme](https://github.com/sch246/dsh-meme)（fork） | `main` | `link:` | 表情包搜索、主动斗图与贴纸建库 |
| **会话加速** | [sch246/dsh-session-accelerator](https://github.com/sch246/dsh-session-accelerator) | `main` | `link:` | 会话持久层缓存与工作区启动加速 |

### L2 · 多 Agent / 深度协作与自维护扩展

| 插件 | 来源 | 分支 / 版本 | 安装方式 | 配套 Skill / 备注 |
|---|---|---|---|---|
| **ACP 适配器** | [sch246/dsh-acp-adapter](https://github.com/sch246/dsh-acp-adapter)（fork） | `0.2.2-rc.5.7-agy-hook` | **`file:`（严禁 `link:`）** | 接入 Antigravity / Codex / Claude / OpenCode，见 [`templates/acp-minimal.patch.yml`](templates/acp-minimal.patch.yml) |
| **网状多 Agent 编排** | [sch246/dsh-nexus](https://github.com/sch246/dsh-nexus)（fork） | `main` | `link:` | DeepSeek / Codex / Antigravity / Claude 平级网状协同 |
| **跨工作区会话总线** | [sch246/dsh-session-bus](https://github.com/sch246/dsh-session-bus) | `main` | `link:` | 零依赖跨工作区消息总线（`queue`/`steer`/`inject`）、绑定子代理控制、多设备外部信箱（如 Skyboard）与会话/工作区生命周期管理 |
| **工作区意图树** | [sch246/dsh-intent-tree](https://github.com/sch246/dsh-intent-tree) | `main` | `link:` (`packages/dsh-workspace-intent-tree`) | **插件仓库内置** `skills/intent-tree/SKILL.md`（同仓 `dsh-guild` 默认不推荐启用） |
| **后台觉照** | [sch246/dsh-awareness](https://github.com/sch246/dsh-awareness) | `main` | `link:` | 后台元认知观察与偏航提醒 |
| **内核热更新控制台** | 已内置于核心 Fork | `extensions/dsh-kernel-console` | `link:` | 提供 `kernel_update` / `kernel_eval` 工具与拓扑热更新面板 |

> **为什么 `dsh-acp-adapter` 必须用 `file:` 安装？**
> 该仓 `node_modules` 含有 `@deepseek-ai/*` 开发依赖；若用 `link:` 软链会导致双 Cordis 实例冲突。使用 `file:` 只会按 `package.json#files` 白名单硬链构建产物。

### L3 · 按需工具与趣味扩展

| 插件 | 来源 | 安装方式 | 说明 |
|---|---|---|---|
| **生图插件** | `@kadaliao/dsh-images` | `npm` (`0.12.0`) | 图片生成与管理 |
| **鲸鱼桌宠挂件** | `dsh-whale-widget` | `npm` (`0.4.2`) | 侧边互动小挂件 |
| **Android 控机** | `@huanlin/dsh-plugin-android-use` | `npm` (`^0.4.2`) | ADB 操控真机（**插件运行时自动注册 `android-use` Skill**） |
| **Gemini 搜索** | [sch246/dsh-gemini-search-tool](https://github.com/sch246/dsh-gemini-search-tool) | `link:` | Gemini Grounding Google Search 工具 |
| **和风天气** | [sch246/dsh-weather-tool](https://github.com/sch246/dsh-weather-tool) | `link:` | 天气查询工具 |
| **跑团 / 演员预设** | [sch246/dsh-roleplay](https://github.com/sch246/dsh-roleplay) | `link:` | 交互式跑团与零框架 `actor` 预设（搭配 [sch246/roleplay-direction-skill](https://github.com/sch246/roleplay-direction-skill)） |

### 配套桌面伴侣（Companion，独立运行，非 DSH 宿主插件）

| 项目 | 仓库 | 平台 / 运行时 | 联动方式 | 作用 |
|---|---|---|---|---|
| **Skyboard** | [sch246/skyboard](https://github.com/sch246/skyboard) | Windows 10/11（Python 3.11+） | 可选直连 `dsh-session-bus` / `dsh-workspace-intent-tree` | 轻量键盘优先桌面视觉伴侣：截图隐身双向画笔、双流视觉/OCR 感知、内嵌脚本与自愈重启；连入 `dsh-session-bus` 后支持多设备信箱（`active:skyboard` / `group:skyboard`）与 DSH 多会话异步协同 |

---

## 三、Skill 归属约定与安装

1. **归属单一插件的 Skill → 直接放插件仓库里**：
   - `intent-tree` → 位于 `sch246/dsh-intent-tree` 仓库内 `packages/dsh-workspace-intent-tree/skills/intent-tree/`
   - `android-use` → 位于 `@huanlin/dsh-plugin-android-use` 包内，启用即通过 `ctx.skills.register(...)` 自动生效
2. **DSH 宿主级专属 Skill → 专门放在本仓 [`skills/`](skills/) 目录**：
   - [`skills/dsh-self-modify`](skills/dsh-self-modify/SKILL.md) — 修改 DSH 核心或已挂载插件时的风险分级、热更新阶梯与隔离验证规范
   - [`skills/dsh-manage-plugin-changes`](skills/dsh-manage-plugin-changes/SKILL.md) — 外置插件增删、升级、回滚与 `file:`/`link:` 诊断规程
   - [`skills/find-plugins`](skills/find-plugins/SKILL.md) — 从 GitHub `dsh-plugin` 主题发现并安装社区插件
3. **跨宿主通用的 Prompt 与 Skill**：
   - 协作底线 + `love.md` + 核心 5 Skill → [sch246/agent-skills](https://github.com/sch246/agent-skills)
   - 通用工程工作流 Skill → [mattpocock/skills](https://github.com/mattpocock/skills)

一键链接本仓 DSH 专属 Skill（可选传入本地插件目录自动链接 `intent-tree`）：

```bash
./scripts/install-dsh-skills.sh
# 若也 clone 了 dsh-intent-tree，可顺手把它的内置 skill 一起链上：
./scripts/install-dsh-skills.sh --intent-tree /path/to/dsh-intent-tree
```

---

## 四、通用整合包架构与极简上手（运行态 + 开发态一体）

本仓自带极薄、零外部依赖的 Node ESM 三脚本，把 **运行态（给朋友一键开箱）** 与 **开发态（本机魔改引擎或插件）** 统一在同一套目录契约下：

```text
<pack-root>/                       # 任意目录，如 ~/dsh-pack
├── dsh-index/                     # 本仓（manifest.json + scripts/ + templates/ + skills/）
├── pack.local.json                # 【可选，不提交】开发态覆盖声明：把指定引擎/插件切到外部源码仓
├── engines/                       # 引擎池（主仓 engines/main + 开发 worktree）
├── plugins/                       # 受管插件池（直接 plugins/<id>/ 干净 git 仓，无多余版本嵌套）
└── instances/
    ├── current -> main            # 当前默认实例
    ├── main/                      # 主运行实例（engine 软链 + 独立 home/ 作为 DSH_HOME）
    └── dev/                       # 可选开发沙箱（独立 home，随时重建/验证，不污染主实例）
```

### 方式 0：直接让手头的 Agent 照着装

如果你本机已有任意编程 Agent（Claude Code / Codex / Cursor / 官方 DSH 等），直接把两个链接丢给它：

> 请读取 `https://github.com/sch246/dsh-index` 的 `README.md` 和 `manifest.json`，用 `scripts/install-pack.mjs` 为我装配一套 **L1 档位** 的 DSH 实例，再按 `https://github.com/sch246/agent-skills` 配置 `AGENTS.compact.md` 与基础 Skill。

### 方式 1：一条命令装配并启动（推荐）

```bash
mkdir -p ~/dsh-pack && cd ~/dsh-pack
git clone https://github.com/sch246/dsh-index.git

# 1) 装配主实例（默认 L1 推荐工作台；想装 L1+L2 改用 --tier L2，加 --dry-run 可先预览）
node dsh-index/scripts/install-pack.mjs --instance main --tier L1 --set-current --sync-skills

# 2) 启动实例（直跑模式；想启用双代际零断线网关加 --gateway）
node dsh-index/scripts/run-instance.mjs --instance main --port 3082
```

- **三脚本分工**：
  - [`scripts/install-pack.mjs`](scripts/install-pack.mjs) — 读 `manifest.json` + 可选 `pack.local.json`，拉取/构建引擎与选定档位插件，自动区分 `link:`/`file:`/`npm` 挂进指定实例。
  - [`scripts/sync-file-plugins.mjs`](scripts/sync-file-plugins.mjs) — 自动比对 `file:` 插件构建产物 inode，变更时刷新 profile `node_modules` 硬链（`run-instance.mjs` 启动前会自动调用）。
  - [`scripts/run-instance.mjs`](scripts/run-instance.mjs) — 统一启动任意实例（直跑 `dsh web` 或 `--gateway` 双代际网关，不绑死 systemd/Nginx）。
- **无缝切入开发态（不搬家、不脏主实例）**：
  - 参考 [`templates/pack.local.example.json`](templates/pack.local.example.json) 在 `<pack-root>/pack.local.json` 声明你的本地引擎 worktree 或外部插件源码仓路径（或临时传 `--override dsh-context-os=/path/to/repo`），再一键装配隔离沙箱：
  ```bash
  node dsh-index/scripts/install-pack.mjs --instance dev --tier L2 --no-build --sync-skills
  node dsh-index/scripts/run-instance.mjs --instance dev --port 3083
  ```

### 方式 2：手动分步装配（备查）

```bash
# 1) 拉取并构建核心 Fork（如需锁定快照可用 v0.2.2-rc.5-sch246.3）
git clone --branch release/0.2.2-rc.5-sch246 https://github.com/sch246/deepseek-harness.git
cd deepseek-harness && pnpm install && pnpm build

# 2) 按需 clone 插件并挂载（注意 dsh-acp-adapter 必须用 file:）
pnpm dsh plugin --profile web add link:/path/to/dsh-context-os/packages/dsh-context-plugin
pnpm dsh plugin --profile web add link:/path/to/dsh-context-os/packages/dsh-workspace-node-tree
pnpm dsh plugin --profile web add link:/path/to/dsh-meme
pnpm dsh plugin --profile web add file:/path/to/dsh-acp-adapter
```

### 3. （可选）接入 ACP 外部 Agent

参考 [`templates/acp-minimal.patch.yml`](templates/acp-minimal.patch.yml)，把你本机已登录的 ACP CLI（`agy` / `codex-acp` / `claude-agent-acp` / `opencode`）贴进 `<instance>/home/profiles/web/cordis.patch.yml` 即可。

### 4. 配上灵魂（Prompt & Skill）

```bash
# 1) 通用底线 + 核心 Skill
git clone https://github.com/sch246/agent-skills.git
cd agent-skills
cp prompts/AGENTS.compact.md "${DSH_HOME:-$HOME/.dsh}/AGENTS.md"
./install.sh

# 2) DSH 专属 Skill（若 install-pack 已加 --sync-skills 则本步可省）
cd /path/to/dsh-index
./scripts/install-dsh-skills.sh
```

> 别忘了把 `agent-skills/prompts/love.md` 贴进 `dsh-prompt-profiles` 当一个可开关片段（雾）。

## License

MIT
