# ADR-0002：OpenBot 能力的客户端架构（DeepSeek Harness 二开）

- 状态：**部分作废**（2026-12-03，v0.3.0）。DSH 能力调研与分层保留；“对话留在 DSH 官方客户端、Hola 只做资产壳”的结论作废。现行方案为 Hola 自研聊天界面 + Server 以 stdio JSON-RPC 桥接 `dsh --profile sdk`，见 `docs/prd/v0.3.0_Hola_AI会话二开需求.md`。
- 日期：2026-12-02
- 决策者：客户端工程师
- 关联：ADR-0001（Harness 集成方式）、`docs/prd/v0.0.2_标准化规范.md`

## 背景

需求是在 Hola 产品里基于 DeepSeek Harness（DSH）二开一个 **OpenBot** 功能，包含两块：

1. **会话管理**：会话可配置目录、Agents（成员）、附件。
2. **资产管理**：Skill、MCPs、Agents、项目管理、任务管理、资源管理。
3. UI 采用苹果风，且必须符合仓库规范。

现状（截至本 ADR）：

- Hola 产品端只有 Web（`apps/hola/src`，Vite + React + antd）与 Tauri 桌面骨架；桌面未打包。
- 已有四个自研插件：`hola-brand`、`hola-account`、`hola-host`、`session-persistence-mysql`。
- 产品层 `/sessions` 读写 `hola_sessions`；Harness 会话在 `dsh_sessions`；**两层没有映射**（`AGENTS.md` 标为 M3 待定）。
- 产品端的 AI 服务商 / Skills / MCP / Agent 设置页**仍未做**；`ai_providers`、`skills`、`mcp_servers`、`agents` 表已建但无 API 使用。
- `apps/hola/src-tauri` 为骨架：`bundle.active=false`、无图标、未打包验证。

本 ADR 只回答一个问题：**这块能力在客户端怎么分层落地**，不替代 PM 的 PRD，也不定义 Server 接口细节。

## 调研结论：DSH 实际提供了什么

版本固定为 `0.2.2-rc.5`（ADR-0001）。DSH 是 Cordis 的"一切皆插件"运行时，对客户端而言有四个可用的扩展面：

| 扩展面          | 形态                                                                                                                                     | 适用                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Host 服务       | `ctx.sessions`、`ctx.workspaces`、`ctx.skills`、`ctx.mcpManager` 等                                                                      | 写插件、加业务规则                                         |
| Remote 命名空间 | Typert RPC，浏览器侧 `ctx.remote.*`，走 `/api/remote.mux` WebSocket                                                                      | 自研前端读数据、发命令                                     |
| 客户端 UI 槽位  | `SlotMap`：`sidebar.workspaces`、`sidebar.session.row.trailing`、`sidebar.settings`、`workspace.picker`、`attachment.list`、`settings.*` | 在 DSH 官方界面里注入业务 UI                               |
| SDK 协议        | JSON-RPC 2.0，**仅 stdio**（`dsh-sdk-jsonrpc-server`）                                                                                   | 进程外客户端（CLI、桌面 sidecar），不是给浏览器/手机直连的 |

已验证的 Remote 命名空间：`session`、`workspace`、`skills`、`mcpManager`、`settings`、`pluginInventory`、`job`、`goals`、`commands`、`fileReferences`、`directoryPicker`、`credentials`、`account`。

默认 `web` 组合的装载情况（核对了 `.dsh/profiles/web/cordis.patch.yml` 与
`@deepseek-ai/dsh-web-app/cordis.patch.yml`）：

- 已默认装载：`workspace`、`workspace-controller`、`workspace-files`、`job-controller`、
  `mcp-manager`、`skill-filesystem`、`ui-skill`、`ui-attachment`、`agent-preset-registry`、`ui-agent-team`。
- **未默认装载**：`@deepseek-ai/dsh-agent-team`（团队服务）。只有客户端 `ui-agent-team`，没有后端
  `TeamService`。要用"Agents（成员）"的团队形态，必须先在 profile 里挂这个插件并验证。

### 需求到能力的逐条映射

| 需求                        | DSH 现成能力                                                                                                                                                 | 结论                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 会话配置**目录**            | `SessionCreateRequest { workspaceId \| cwd }`；`SessionHeader.cwd`（绝对路径，持久化）；SDK `session/working-directory/set`                                  | 有，直接接。`workspaceId` 优先于裸 `cwd`                                                                                             |
| 会话配置 **Agents（成员）** | `agentPreset` 写入 `SessionHeader`（持久化，恢复时校验）；`AgentPresetRegistry`；`dsh-agent-team` 的 `TeamMemberSnapshot`                                    | 语义要拆：**预设**是单会话人格/工具集；**团队**是多成员协作。需求里的"成员"更像团队，必须二选一或都做                                |
| 会话**附件**                | `dsh-attachment`：图片校验/归一化、文件按字节存、模型按只读路径读；持久事件不含 base64                                                                       | **没有"会话级附件夹"**。附件是挂在 prompt 上的；要做会话级清单需自建                                                                 |
| **Skill** 资产              | `ctx.remote.skills.list`（按会话 cwd + preset 解析可见清单）；来源 `project-dsh / project-agents / user-dsh / custom / bundled`；`skill-filesystem` 负责落盘 | 读有、写无；"编辑 Skill"= 编辑文件目录，不是接口                                                                                     |
| **MCPs** 资产               | `ctx.mcpManager`：条目（stdio / streamable-http）、`restart`、`probe`、`watch`、聚合状态                                                                     | 有完整管理面，可直接做成列表 + 健康状态                                                                                              |
| **Agents** 资产             | `AgentPresetRegistry`（id/name/description/order/plugins、`isDefault`、broken 原因）+ 插件清单                                                               | 列表可读；新建/编辑要改 Cordis 预设配置，不是普通表单                                                                                |
| **项目管理**                | `WorkspaceRegistry`：`path`、`title`、有序 `sessionIds`、pin、archive、排序；`WorkspaceController` 有 create/rename/delete/reorder                           | 运行时天然有"项目"，但不存产品元数据（描述、归属、排序）。建议产品表存项目与会话归属，DSH Workspace 作运行时镜像，**只认一个事实源** |
| **任务管理**                | 三个不同概念：`job`（会话内长任务，可 kill/follow）、`schedule`（定时）、`agent-team` 任务板（subject/status/owner/blockedBy/writeScopes）                   | 协作看板建议产品表（可分派、可排序）；`job` 只做运行时观测，两者分成两个 Tab，绝不混成一个列表                                       |
| **资源管理**                | `workspace-files`、`client-resources` 的 `file:` 协议、文件引用 `fileReferences/list`                                                                        | 可做文件树 + 预览；二进制/大文件不要走 JSON                                                                                          |

### 三个必须提前知道的缺口

1. **会话级附件没有官方 API**。`appendPluginRecord` 明确只允许 `packages/experimental/` 的生产代码调用，自研插件不能借它存"会话附件清单"。方案：产品层表（BFF）+ 附件 ID 引用，或先只做"随 prompt 附件 + 历史回看"。
2. **`hola_sessions` 与 `dsh_sessions` 无映射**。会话管理页要展示 Harness 会话，必须先做 M3 映射，否则会出现"列表里看不到刚聊的会话"。
3. **上游是 developer preview**，破坏性变更已在 ADR-0001 里承认。所有 Remote 调用必须集中在一层适配器，不能散在组件里。

## 备选方案

### 方案 A：全部做进 DSH 官方 Web 客户端（纯插件）

用 `SlotMap` 注入侧栏、会话头、设置页。

- 优点：最快；对话流、消息渲染、审批、附件上传全部白拿；只维护插件。
- 缺点：布局受上游约束（三栏、间距、动效都是上游的），"苹果风"只能做到局部；上游改版直接冲击；资产管理放不进设置页的窄容器。

### 方案 B：Hola 自研外壳 + BFF

`apps/hola` 自己写全部页面，Server 做 BFF 调 Remote。

- 优点：视觉与信息架构完全可控，端侧（桌面/移动）可复用；符合"苹果风"要求。
- 缺点：对话 UI 要重写——消息流、工具卡、审批、图片、断线重连，这是 DSH 最贵的部分，重写等于第二个产品。

### 方案 C：混合（推荐）

- **对话与消息**：留在 DSH 客户端，用插件注入业务位（会话头配置入口、侧栏项目树、设置页）。
- **资产与项目**：放 Hola 外壳（`5175`），做成独立页面，经 Server BFF 聚合 `remote.*` 与 MySQL。
- 两端共享一套主题 token 与登录态。

优点：把最贵的对话 UI 交给上游，把差异化的资产/项目/任务做成自己的；升级面收敛在插件与 BFF 适配层。
缺点：两个前端并存，需要统一登录、主题、路由心智。

**决策：采用方案 C。** 若 M2 的 spike 证明自研 Vite 客户端无法被 DSH 加载（ADR-0001 已列该风险），退化为方案 A 起步，资产页仍留在 Hola 外壳。

## 客户端分层

```
apps/hola/
├─ src/
│  ├─ pages/
│  │  ├─ Sessions/          # 会话列表 + 配置抽屉（新）
│  │  ├─ Assets/            # Skill / MCP / Agents 资产中心（新）
│  │  ├─ Projects/          # 项目（Workspace）管理（新）
│  │  └─ Tasks/             # 任务（job / team task）（新）
│  ├─ widgets/
│  │  ├─ apis/              # 唯一后端入口，按域拆文件，组件内禁止 fetch
│  │  ├─ components/        # SessionConfigDrawer / AssetCard / ProjectTree / TaskBoard
│  │  ├─ libs/              # remote 适配器、错误描述、格式化
│  │  └─ themes/            # 苹果风 token（扩展现有 config.ts）
│  └─ platform/             # 目录选择、文件定位、通知、深链；web / desktop 两套
├─ harness-plugins/
│  └─ openbot-session/      # 会话头配置入口 + 侧栏项目树注入（新）
```

约束（来自规范 §3.3/§3.4）：

- 页面私有样式只用 `*.module.css`；组件文件 PascalCase；禁止页面里 `fetch`。
- 平台差异只进 `src/platform/`，页面里禁止 `isTauri`。
- 桌面运行时（sidecar、本地 `DSH_HOME`、本地凭据）只进 `src-tauri/` 或 `platform/desktop/`。

### 会话创建链路（推荐顺序）

1. 选项目 → 得到 `workspaceId`（没有则先 `workspace.create(path, title)`）。
2. 选 Agents → `agentPreset`（单预设）；若选团队，走 `agent-team`，与预设互斥。
3. 选附件 → 先入本地上传队列；创建成功后再随首条 prompt 提交（图片走 attachment，文件走只读路径）。
4. 创建 → `session.create({ workspaceId, agentPreset })` → 跳 DSH 会话页。

**注意**：`session.create` 不接受附件；附件只能随 prompt 提交。这是交互上必须先讲清楚的限制，否则会做出一个"创建时上传、创建后丢失"的假功能。

## 端侧策略（Android / iOS / 鸿蒙）

本期范围是 Web + Tauri 桌面。原生端只定边界，不实现。

| 端            | 能否内置 DSH                           | 结论                                                                                                           |
| ------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Web           | 否（只做客户端）                       | 现有形态                                                                                                       |
| Tauri 桌面    | 可以（Node sidecar + 本地 `DSH_HOME`） | 会话目录用原生目录选择器；本地文件/终端是桌面独占能力                                                          |
| Android / iOS | **不能**                               | 没有 Node/fs/bash 进程模型；DSH Host 必须在服务端（每用户一个 `dsh web`）。App 只做薄客户端：BFF REST + SSE/WS |
| 鸿蒙          | **不能**                               | 同上；ArkTS/ArkUI 薄客户端                                                                                     |

因此原生端的产品形态是"遥控器"：会话在服务端跑，App 负责看、发、审批、收通知。关键约束：

- **审批是阻塞交互**。DSH 的 `approval/request` 若不能在手机上及时处理，会话就卡住。原生端必须支持推送 + 一键允许/拒绝。
- SDK 的 JSON-RPC 是 stdio，手机不能直连；原生端统一走 Server BFF，不实现 Typert 协议。
- 离线只做只读缓存（最近会话、最近消息），不做离线执行。
- 跨端协议先进 `packages/contracts`（⏳ 本期应建），否则三端各写一套 zod。

## 苹果风：只改 token，不写死颜色

在 `widgets/themes/config.ts` 扩展，不新增第二套主题系统。

| 维度     | 取值                                                              | 说明                                      |
| -------- | ----------------------------------------------------------------- | ----------------------------------------- |
| 页面底色 | `#f5f5f7`                                                         | 分组背景，卡片纯白                        |
| 卡片     | 白底、无边框、`borderRadius 12`、阴影 `0 1px 2px rgba(0,0,0,.04)` | 单一海拔，不做多层投影                    |
| 分割线   | `1px`，`rgba(0,0,0,.06)`                                          | 不用重边框                                |
| 字体     | `-apple-system, "SF Pro Text", "PingFang SC", ...`                | 数字用 `fontVariantNumeric: tabular-nums` |
| 字号     | 22 / 17 / 15 / 13 / 11                                            | 标题/正文/次要/辅助/角标，共五级          |
| 圆角     | 容器 12、控件 8、胶囊 999                                         | 与 antd `borderRadius` 对齐               |
| 主色     | 保留 `#1677ff`                                                    | 不顺手换品牌色，只收敛使用面积            |
| 动效     | `160ms ease-out`；只动透明度与位移                                | 尊重 `prefers-reduced-motion`             |
| 选中态   | 中性填充 `rgba(0,0,0,.05)` + 主色图标                             | 不用整行主色块                            |

antd v6 注意：`Space orientation`（不是 `direction`）、`Tag variant="filled"`、`Modal destroyOnHidden`、行高传倍数（manager 曾因传 `22` 出过整页留白事故）。

## 页面与交互（线框）

### 1. 会话

```
┌───────────────┬─────────────────────────────────┬──────────────┐
│ 项目            │  对话（DSH 客户端承载）            │ 会话设置       │
│ ▸ colax        │                                 │ 目录  ~/colax │
│   • 修登录      │                                 │ Agents  [预设] │
│   • 主题重构    │                                 │ 附件    3 个   │
│ ▸ hola         │                                 │ ───────────  │
│ + 新建项目      │                                 │ [归档] [删除]  │
└───────────────┴─────────────────────────────────┴──────────────┘
```

- 会话行 hover 出「⋯」，菜单：重命名 / 置顶 / 归档 / 复制 ID。
- 设置用右侧抽屉（移动端改底部 Sheet），字段改动即时保存，失败回滚并 `message.error`。
- 删除会话是两次确认（`Popconfirm` + 输入标题），因为不可恢复。

### 2. 资产中心

左侧分区：Skill / MCPs / Agents；右侧卡片网格，每卡显示名称、来源、状态点、最近使用。

- MCP 卡显示连接状态（已连接/连接中/失败 + 错误摘要），提供「重连」「测试」。
- Skill 卡只读展示 + 「在目录中打开」；编辑跳文件，不做在线编辑器（避免和上游目录结构打架）。
- Agent 卡显示是否默认、是否 broken；编辑跳 Cordis 预设，表单只做只读详情 + 跳转。

### 3. 项目 / 任务

- 项目 = Workspace：路径、标题、会话数、置顶/归档；拖拽排序（`insertBefore`）。
- 任务：默认展示 `job`（运行中/已完成/已停止，可看输出尾、可停止）；团队任务板作为第二 Tab。**不要**把 schedule 混进同一个列表。

## 验收口径（端侧部分）

1. 新建会话：选项目/预设/附件后创建成功，刷新后配置不丢；未选项目时给出明确引导，不静默落默认目录。
2. 附件：图片在历史里可见；文件给出只读路径；上传失败可重试；超限有明确文案。
3. 资产：MCP 断连有状态与重连；Skill 清单随会话 cwd 变化；Agent preset 与默认项标识正确。
4. 视觉：浅/深/跟随系统三态切换无闪白；字号/密度三维独立；390px 下设置改底部 Sheet。
5. 性能：首屏 JS gzip 目标 ≤ 200KB（manager 目前 1.02MB/327KB gzip 已报警），资产页必须路由级 code split。
6. 无障碍：全部操作键盘可达；抽屉焦点陷阱；图标按钮有 `aria-label`。

以上 5 的 200KB 是**验收目标**，不是实测值。

## 合规与交付

- 分支：`feat_v0.2.0`（需求，minor+1）；PRD 由 PM 落 `docs/prd/v0.2.0_*.md`。
- 本 ADR 为纯文档，不 bump 版本。
- 目录：不新增 `docs/research/`；调研结论并入 ADR（规范 §6 只允许 prd/adr/api/architecture/assets）。
- 测试：`apps/hola/test/unit|api|ui`；插件用例放各自 `test/`；UI 用 Playwright（当前仓库未装，需要先补基建）。
- 提交信息英文、产品文案中文（规范 §1.2）。

## WBS（客户端部分，人日）

| 项         | 内容                                        | 估时     |
| ---------- | ------------------------------------------- | -------- |
| 主题 token | 扩展 `themes/config.ts`，暗色/字号/密度回归 | 0.5      |
| 壳层       | 路由与导航、登录态复用、错误边界            | 1        |
| 会话页     | 列表、配置抽屉、创建流程、归档/删除         | 2        |
| 资产中心   | Skill / MCP / Agents 三区 + 状态与重连      | 3        |
| 项目页     | 列表、重命名、排序、归档                    | 1        |
| 任务页     | job 列表与输出尾、团队任务板                | 2        |
| 插件       | 会话头入口 + 侧栏项目树注入                 | 2        |
| 测试       | 单元 + UI 关键路径                          | 2        |
| 合计       |                                             | **13.5** |

关键路径：M3 会话映射 → BFF 接口 → 会话页；资产中心可并行。

## 未验证与风险

- **未实测**：没有启动 DSH 去真实调用 `remote.*`，接口结论来自已安装包的类型与 README（`0.2.2-rc.5`）；
  默认插件装载情况已从 profile 补丁核对，但没有实际发起调用验证权限与返回。
- **`agent-team` 服务默认未装载**，只有客户端 UI。若"成员"要按团队做，需新增 profile 插件并做一次 spike；
  否则本期只能用 `agentPreset` 表达"成员"。
- 会话级附件的产品表方案需 Server 侧确认归属（`hola_sessions` 还是新表）。
- 桌面打包仍未验证（图标、`bundle.active`、sidecar 路径）。
- 原生端（Android/iOS/鸿蒙）本期不做；若要做，BFF 与 `packages/contracts` 必须先落地。

## 后果

- 正面：对话能力不重写；资产/项目是自有资产；端侧升级路径清晰（BFF）。
- 负面：两个前端并存；上游 rc 变更会同时打到插件与 BFF 适配层；需要一套共享主题包避免视觉漂移。
- 后续：M3 完成后回填本文"会话映射"一节；桌面打包验证后补端侧性能实测数据。
