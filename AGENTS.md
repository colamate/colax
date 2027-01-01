# AGENTS.md

CodeX（Hola 产品端 + Manager 管理端 + Server）的单仓 monorepo。当前落地了 **Server**、一个最小可用的
**Manager Web（`apps/manager`）**、**Hola 产品端 Web（`apps/hola`）** 和四个 **DeepSeek Harness 插件
（`apps/hola/harness-plugins/*`）**；`apps/hola/src-tauri` 已完成桌面打包验证（`bundle.active: true`，生成 `.app`/`.dmg`），
`packages/contracts` **已落地**（共享类型包，Hola 已消费 Session/Chat 契约）。以磁盘和 `pnpm-workspace.yaml` 为准。

## 开发流程强制要求（MUST，先读）

> 本节优先于 `docs/prd/v0.0.2_标准化规范.md` §16.4、§17 中的旧分支命名；两份文档不一致时以本节为准。

### 0. 全链路 / 全套功能开发原则（MUST，禁止单点开发）

任何需求或缺陷都不得只改一个接口、一个按钮或一个局部组件就宣布完成；必须从用户可见入口到后端状态闭环检查并交付完整配套：

- **入口与交互**：输入框、快捷键、菜单、命令面板、空态/加载/错误/禁用/键盘可达性。
- **会话框与页头**：运行中/完成/失败状态、标题/副标题/徽标、会话属性、消息卡片与操作。
- **设置与偏好**：对应设置项、持久化、默认值、切换后的实时生效与回退。
- **后端与协议**：请求/响应、流式帧、事件落库、历史回放、分页/恢复、错误码与超时。
- **数据与迁移**：表结构/索引/迁移脚本/种子数据与向后兼容。
- **测试全套**：单元测试、API 自动化、Playwright UI 自动化、真实入口本地冒烟，缺一不可。
- **文档同步**：受影响的 `AGENTS.md`、`docs/`、`.env.example`、README 与版本号同步更新。

提交/PR 说明必须逐项列出上述配套项与验证结果；任何一项发现缺失，先补齐配套功能再做交付，而不是把未完成的配套留给后续用户反馈。

### 1. 所有需求与缺陷一律从主干拉分支

- 开始任何需求或缺陷前，先 `git fetch origin`，从**最新 `main`** 拉新分支；**禁止**在 `main` 上开发、提交或推送。
- **需求分支**：`feat_v0.<X>.0`。`X` 为自增正整数，从 `v0.1.0` 起；取 `origin` 上已有需求分支、已合入 PRD 与版本记录中的最大 `X` 再加 1。
- **缺陷分支**：`feat_v0.<X>.<Y>`。`X` 为被修复版本所在的需求线（与需求分支同一个 `X`），`Y` 从 1 起自增；取该线已有修复分支与补丁版本的最大 `Y` 再加 1。
- 示例：需求 `feat_v0.1.0`；该线第 1 个缺陷 `feat_v0.1.1`，第 2 个 `feat_v0.1.2`；下一个需求 `feat_v0.2.0`。
- 缺陷分支沿用 `feat_` 前缀是**有意约定**，不再使用旧的 `bug_<slug>`；新分支不得使用 `<slug>` 式命名。
- 分支名中的版本号即本次交付版本号，也就是仓库统一版本号：根 `package.json` 为唯一事实源；**需求** bump minor（如 `0.13.0 → 0.14.0`），**缺陷** bump patch（如 `0.13.0 → 0.13.1`）；同一次交付的 PRD、根 `package.json`、`apps/*` 与 Harness 插件的 `package.json`、`src-tauri/tauri.conf.json` 必须与之一致，各包禁止独立递增；禁止跳号、回退或一个版本号多处复用。
- 一个分支只做一件事，需求与缺陷不得混在同一分支。`main` 只接受 PR 合并，禁止直推与强推。
- 存量分支（`feat_auth-cookie-1d`、`feat_hola-app` 等）不追溯重命名；本次规则自新分支起执行。

### 2. 开发完成后必须本地启动验证

- 在仓库根执行 `pnpm --filter @colax/server db:seed`，再启动 Server 与受影响前端（`pnpm dev`、`pnpm --filter @colax/manager dev`、`pnpm --filter @colax/hola dev`）。
- 冒烟检查至少包含：`GET /healthz` 正常；前端可登录；本次改动的入口、主路径、异常路径各走一遍。
- 涉及 UI 的改动在 PR 附截图或录屏；PR 的「回归结果」必须写实际执行的命令与结果，不能只写「已自测」。

### 3. 每个需求/缺陷都必须有自动化测试（测试经理负责）

- 最低覆盖四类，缺一不可：
  - **单元测试**：纯函数、Token 映射、参数校验、工具函数、配置与发布脚本。
  - **API 自动化**：鉴权、成功、参数错误、权限不足、边界条件。
  - **UI 自动化**：登录，以及本次改动的入口、切换、持久化、退出等关键路径。
  - **端形态覆盖**：同一改动涉及 Hola 时必须同时覆盖 **Online 版本**（Web / Hola Online 云端形态）与**桌面版本**（Tauri WebView 形态，含统一版与 Online 版共享前端）；桌面端原生行为（Rust 导航、打包配置等）必须有 Rust 单测或等价可执行测试。
- 测试文件放在**被测模块自己的测试目录**：
  - `apps/server`：按 v0.0.2 §13 与源码同目录 `<name>.test.ts`（规范明确禁止新建 `tests/`）；跨模块 API 用例放模块根 `<module>.test.ts`。
  - `apps/manager`、`apps/hola`：`test/unit/`、`test/api/`（涉及接口时）、`test/ui/`（Playwright）。
  - `packages/*`、`apps/hola/harness-plugins/*`：`test/<target>.test.ts`。
- 测试经理在同一分支提交用例并 Review 断言；开发不得删除、跳过或放宽断言来让流水线变绿。
- 需求 PR 无新增/更新用例、缺陷 PR 无「修复前失败、修复后通过」的回归用例，一律不予合并。

### 3.1 缺陷强制闭环规则（MUST）

- **所有缺陷必须先修复再补齐自动化测试**：修复完成不等于交付完成，必须提交覆盖该缺陷的回归用例并跑通；缺少回归用例的缺陷 PR 禁止合并。
- **每个需求与缺陷迭代必须验证增量 bug 与存量 bug**：
  - 增量：本次新增/修改逻辑的正常路径、失败路径与边界条件。
  - 存量：受影响的既有功能与历史缺陷回归用例必须全量重跑，不得只跑新用例；不得删除、跳过或放宽历史断言。
- **测试必须覆盖 Online 版本与桌面版本**：任何影响 Hola 登录/会话/路由/构建的改动，PR 必须列出 Online（Web 或 Hola Online）与桌面（Tauri）两侧的用例与结果；仅覆盖一侧不予合并。
- **每次 GitHub 发布新桌面版本或 Cloudflare 部署新版本后，必须自动验证生产环境的桌面版与在线版**：
  - 在线版：`pnpm verify:production:online` / `Production Smoke` 工作流校验生产域名、健康探针、OAuth 落地参数与配置。
  - 桌面版：`pnpm verify:production:release` / `Production Smoke` 工作流校验 GitHub Release 的统一版与 Online 版全部安装包、`SHA256SUMS.txt`、哈希以及 macOS 应用签名与版本号。
  - 验证结果必须留痕在 PR、Release 或部署记录中；生产验证失败按缺陷处理并补回归用例。

### 4. 合并主干或推送到远程前必须执行自动化测试

- 在**最新提交**上依次执行，全部通过才允许 push 或合并：

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm --filter @colax/server db:seed   # 涉及 server 或 DB 时
pnpm test
pnpm build
```

- 涉及 Rust 桌面端（`apps/hola/src-tauri`）时追加：

```sh
cargo test --manifest-path apps/hola/src-tauri/Cargo.toml
```

- 涉及 Cloudflare 部署或 GitHub Release 时，发布后执行生产验证：

```sh
pnpm verify:production:online
pnpm verify:production:release
```

- CI 必须在 PR 最新 commit 上全绿；本地通过不能替代 CI。
- 失败先修复；禁止 `--no-verify`、跳过用例、放宽断言、关闭 CI 步骤或强推绕过。
- 该约束同样适用于功能分支的推送：未完成自动化测试的分支不得 push 到远程。

## 当前实现状态（先读，省掉大量无效探索）

- 已完成：M0 地基、M1 认证/RBAC、M2 Harness spike（客户端插件 + MySQL 会话 + 每用户独立 Host）。
- Hola 产品代码归位：`apps/hola/harness-plugins/*`（四个插件；`hola-account` 已到 0.2.0）与
  `apps/hola/src`（Web/桌面共享 React 19 前端，Vite root=`src`，登录 + 会话页，走产品端 `/auth`、`/sessions`、
  `/me`、`/hosts/ensure`）。`apps/hola/src-tauri` 为桌面骨架，未打包。Harness 客户端插件通过宿主平台表共享
  React，插件 devDependencies 暂保持 React 18 类型以匹配 DSH `0.2.2-rc.5`。
- **v0.62.0 桌面双存储与官网**：
  - Server 支持 `STORAGE_DRIVER=mysql|sqlite`：MySQL schema 在 `apps/server/src/servers/common/database/schema.mysql.ts`，
    SQLite schema 在 `schema.sqlite.ts`，`client.ts` 按驱动创建 MySQL 池或 `node:sqlite`（WAL/外键/busy timeout），
    `sqlite-schema.ts` 内嵌由 `drizzle.sqlite.config.ts` 生成的建表与 `updated_at` 触发器 SQL；`seed.ts`/`migrate.ts`/
    健康探针/会话搜索与 Harness 同步均处理驱动差异。
  - Harness 新增 `apps/hola/harness-plugins/session-persistence-sqlite`（与 MySQL 后端契约一致：checkpoint 批量提交、
    租约、`userScope`、revision），profile 模板在 `apps/hola/desktop-runtime/profiles/{web,sdk}` 按 `STORAGE_DRIVER`
    选择 MySQL 或 SQLite 插件。
  - 本地模式注册/登录仍只走云端：Hola 前端 `rawCloud` 把 `/auth/*` 发往 `platform.cloudApiBase`；本地 Server 的
    `/auth/*` 返回 `503 CLOUD_AUTH_ONLY`，`authenticateUser` 用 `CLOUD_API_BASE/me` 校验 Bearer token 并把云端账号
    映射到本地 `core_users`（`password_hash` 为空）以满足会话 `owner_id` 外键与隔离。`env.ts` 新增 `STORAGE_DRIVER` /
    `SQLITE_PATH` / `CLOUD_API_BASE` / `COLAX_RUNTIME_ROOT`（打包后解析 profiles 与 dsh）。
  - 桌面运行时：`widgets/platform/runtime-config.ts` 持久化 `colax.hola.runtime.v1`（模式/云端地址/本地地址），
    `desktop.ts` 的 `apiBase`/`cloudApiBase`/`storageMode` 改为动态 getter；首次启动 `DesktopSetup` 选模式，本地模式经
    Tauri 命令 `start_local_runtime` 启随包 Node + Server sidecar 并轮询 `/healthz`，`AboutPanel` 可查看/切换模式并二次确认。
  - 桌面打包：`packages/desktop-runtime` 聚合 DSH 与 Hola 插件依赖；`apps/hola/scripts/prepare-desktop-runtime.mjs`
    部署 Server 生产依赖、运行时依赖、Node 二进制与 profiles 到 `src-tauri/resources/runtime`；Tauri
    `beforeBuildCommand` 自动准备资源并由 `bundle.resources` 打包；Rust `local_runtime.rs` 负责启停与退出清理。
  - 登录页桌面端提供「服务器设置」入口（卡片翻转到背面，登录/注册切换与报错高度过渡动画）：校验并持久化 `cloudApiBase`，立即生效；本地模式修改后会重启 sidecar 以更新
    `CLOUD_API_BASE`；在线版桌面端可在登录前配置实际云端 Server 地址。
  - 桌面双构建：`build:desktop` 为统一桌面版（含随包本地运行时 + 云/本地双模式）；`build:desktop:online` 通过
    `tauri.online.conf.json` 产出轻量在线版桌面端（`Hola Online`，`VITE_HOLA_EDITION=online`，默认云端
    `https://api.colamuse.com`，仅云端模式且不打包本地运行时资源）。
  - 官网：`apps/website`（`@colax/website`，端口 5176）为 Vite + React 19 + CSS Modules + 设计令牌的静态官网，
    首页介绍 Hola 核心能力、云/本地双模式、使用流程、下载与 FAQ；SEO 资源在 `src/index.html` 与 `public/`；
    下载区、顶栏与页脚展示 GitHub 仓库地址与 GitHub Releases 下载入口。
    需求文档见 `docs/prd/v0.62.0_Hola桌面双存储与官网.md`。
  - 桌面端发布：`.github/workflows/desktop-release.yml` 在 macOS / Windows / Linux 构建 Hola 统一版与
    Hola Online 安装包，上传到 GitHub Releases 并生成 `SHA256SUMS.txt`；官网下载入口指向
    `https://github.com/colamate/colax/releases/latest`。本地打包与发布流程见 `deploy/github-releases.md`。
    v0.63.0 起官网顶栏、下载区与页脚展示 GitHub 仓库地址，下载区展示 GitHub Releases 下载地址，桌面端按钮直达最新 Release；
    平台包格式由 `src-tauri/tauri.{macos,windows,linux}.conf.json` 决定，桌面构建脚本通过
    `apps/hola/scripts/pnpm-runner.mjs` 兼容 Windows 下的 pnpm 调用。需求文档见 `docs/prd/v0.63.0_Hola桌面端GitHub发布与官网下载.md`。
  - **Cloudflare 部署（`colamuse.com`）**：官网 `apps/website` 部署为 Worker `colax-website`
    （`colamuse.com`、`www.colamuse.com`，`www` 308 归一到主域）；Hola 前端 `apps/hola` 部署为 Worker
    `colax-hola`（`hola.colamuse.com`，SPA 回退），`/colax-api/*` 经 Worker 反代到 `https://api.colamuse.com`；
    Manager 管理端 `apps/manager` 部署为 Worker `colax-manager`（`manager.colamuse.com`，同源 `/colax-api/*`
    反代；部署域名 `apiBase` 为 `/colax-api`，本地回环仍直连 3000）；云端 API Worker `colax-api`
    （`apps/server/worker/*`，`api.colamuse.com`）复用业务路由并绑定 D1 `colax-cloud`（`STORAGE_DRIVER=d1`，
    SQLite schema；会话/事件/用户/供应商等 MySQL 业务数据已迁移，DSH 日志与刷新令牌不迁移），对话由 Worker
    直连模型 API 流式写事件；工作区文件/终端等本机能力在边缘不可用。部署命令 `pnpm deploy:website` /
    `pnpm deploy:hola` / `pnpm deploy:manager` / `pnpm deploy:api`，详见 `deploy/cloudflare.md`。
- **WebCli_PRO 集成**：`packages/chrome-plugin/webcli` 提供 Chrome MV3 扩展 + 本地 daemon（`127.0.0.1:19825`）+ `wpro` CLI/适配器。
  Hola 设置新增「浏览器扩展」分区（`WebcliPanel`）：桌面端经 Tauri 命令复制扩展到应用数据目录、打开
  `chrome://extensions` 并定位文件夹；Web 端由 Server 复制到 `~/.hola/chrome-plugin/webcli/extension`。
  Server 新增 `/openbot/webcli/*`（status / daemon start|stop / command / install-info / install），
  SDK 对话经 `@colax/hola-webcli` 注册 `webcli_status` / `webcli_command` / `webcli_cli` 工具。
  仅本机运行时启用（`WEBCLI_ENABLED`，默认 development / SQLite / 带 `COLAX_RUNTIME_ROOT` 的桌面本地模式；
  云端部署返回 `enabled:false`）。桌面打包会把 `packages/chrome-plugin/webcli` 复制到
  `resources/runtime/chrome-plugin/webcli`；该目录为第三方来源，已在 `.oxlintrc.json` / `.prettierignore` 中忽略。
- Manager：`apps/manager`（React 19 + Vite 8 + **Ant Design v6**）自 v0.60.0 起更名
  **Alpha Admin**，v0.61.0 起全量组件迁移到 `antd@6` + `@ant-design/icons@6`（ConfigProvider 主题映射
  明暗/字号/密度/强调色，`App.useApp()` 提供 message 上下文），仅壳层布局保留少量 CSS Modules。
  顶栏一级菜单为「首页｜Hola｜权限管理」，Hola 下按左侧 Ant Design Menu 二级/三级菜单组织：
  会话管理（会话看板、会话日志）、运营商管理（运营商看板、运营商 CRUD）、用户管理（用户查询、
  详情、运营商归属与黑名单）。权限管理保留角色/权限目录/管理员账号与审计日志分区（由侧栏三级菜单或移动端顶部二级导航切换，不再叠加页内 Tabs）。
  UI 全部用 `src/widgets/ui` 下的 shadcn 组件，入口 `src/App.tsx`；主题在 `src/common/config/themes.ts`
  （CSS 变量，品牌色由主题编辑器同步）。Web 目录已按规范 §3.3 落地：`common/`、
  `pages/<page>/`、`widgets/{api,ui,lib,module}`，`index.html` 在 `src/`
  （Vite `root: 'src'`）。账户入口在侧栏底部，点开「设置」可进入主题设置或退出登录；
  设置抽屉提供「主题」选项，进入后可参考 Ant Design 主题编辑器实时设置
  `colorPrimary`（`#0c45ff`）、`colorInfo`（`#0c45ff`）、`fontSize`（13）、`sizeStep`（4）、
  `sizeUnit`（2）、`borderRadius`（4）、`wireframe`（false）并持久化到 `colax.manager.theme.v3`，
  其余组件样式使用 Antd 默认样式；原明暗/字号/密度/预设强调色设置已移除。
  v0.64.0 起全页面统一 `widgets/module/page-frame`（操作栏 + 图标分区面板 + 单行表头）
  与 `widgets/module/nav-icons`（一级/二/三级菜单与所有按钮图标），见
  `docs/prd/v0.64.0_Manager全页面排版与图标体系.md`。
  v0.66.0 起补齐设计工程动效层（本地已安装 `emilkowalski/skills`）：`common/styles/motion.css`
  统一按钮按压 `scale(0.97)`，`tokens.css` 提供强 ease-out/ease-in-out 与 120/180/240ms 时长阶梯并同步到
  Antd `motionEase*`/`motionDuration*` 令牌，路由内容淡入、设置抽屉前进/返回方向动效、登录卡片入场、
  顶栏材质实底回退与移动端安全区；`prefers-reduced-motion: reduce` 时 Antd `motion: false` 且按钮不放缩，
  组件视觉仍保持 Antd 默认样式。见 `docs/prd/v0.66.0_Manager设计工程与交互质感改造.md`。
  v0.66.1 修复侧栏二级 13px/三级 12px（500 字重）字号层级，并通过
  `widgets/module/overlay/overlayConfig.ts` 统一全部 Modal/Drawer 的 16px 圆角、描边、浮层阴影、
  固定头尾/滚动正文、32px 圆形关闭热区与 12px 模糊遮罩（降低透明度/增强对比度回退实底），见
  `docs/prd/v0.66.1_修复Manager菜单字号与弹层视觉.md`。
  v0.66.2 起全部列表页（用户查询、会话日志、运营商、管理员、角色、审计日志）采用一屏式表格布局：
  `data-table-page` + `SectionCard fill` 固定搜索/操作栏、表头与底部分页，仅 `.ant-table-body` 独立滚动，
  权限页 Tabs 适配 Antd v6 `.ant-tabs-body-holder`/`.ant-tabs-content-active` 高度链路，见
  `docs/prd/v0.66.2_修复Manager列表页一屏式表格布局.md`。
  v0.66.3 适配 Manager 移动端：顶部一级/二级导航隐藏滚动条并等分 Tab，移动端顶栏使用紧凑品牌；
  `PageToolbar` 筛选控件在 `<768px` 全宽等高（36px）、操作按钮铺满一行；会话日志移除内联固定宽度，
  见 `docs/prd/v0.66.3_修复Manager移动端会话日志筛选与顶部Tab适配.md`。
  v0.66.4 起 `PageToolbar` 在 `<=900px` 使用两列等宽筛选网格、移动端标题区紧凑并隐藏副标题，页面标题桌面 20px/移动 16px；
  表格分页规范为 32px（移动 36px）独立按钮与间距，桌面工具栏单行不换行且 Input/Select/Button 统一 36px 高，
  见 `docs/prd/v0.66.4_修复Manager移动端结果区与工具栏分页规范化.md`。
  对应 Server 路由在 `src/servers/biz/manager/auth.routes.ts`（认证 + `/me`）、
  `admin.routes.ts`（RBAC + 审计）与 `hola.routes.ts`（Hola 运营）；业务按实体拆在
  `src/servers/widgets/manager/{users,managers,roles,audit,operators,hola-metrics,hola-sessions}.service.ts`，
  数据表新增 `core_operators` 与 `core_users.operator_id`（迁移 0014，表名按 scope 规范）。测试在
  `tests/method/servers/biz/manager/{admin,hola-admin}.test.ts`、`apps/manager/test/{unit,ui}`。
- v0.69.0 官网首页重设计：以「正在运行的技术工作台」为视觉概念，重写 `apps/website` 首页为真实场景（开发排障/资料研究/例程自动化）+ 非对称能力面板 + 本地 SQLite/云端 MySQL 可切换数据流向图 + 下载/FAQ；首屏工作台循环演示、场景切换、SVG 流线与减少动效降级；见 `docs/prd/v0.69.0_Hola官网首页重设计.md`。
- v0.70.0 桌面运行时瘦身（P0～P3）：`apps/hola/scripts/prune-desktop-runtime.mjs` 清理开发产物、跨平台残留、未使用的上游 Web/Office/语音包并去重 Server 依赖，随包 Node 去符号并重签；同时补齐 `@colax/chat-stream-bridge` 与 `@colax/hola-webcli` 部署。runtime 1.0G → 280M，`Hola.app` 1.1G → 255.96 MiB、DMG 280M → 78.93 MiB；`HOLA_DESKTOP_RUNTIME_KEEP_FULL=1` 可跳过精简。见 `docs/prd/v0.70.0_Hola桌面运行时瘦身.md`。
- v0.71.0 Hola 入口收敛、长标题遮挡修复与 Codex 风格优化：`entry-ownership.ts` 声明唯一入口归属；删除会话/归档等会话管理动作仅留在会话列表「更多」，应用设置与快捷键仅留在个人菜单，移除会话顶栏「更多操作」与冗余 `SessionPanel`（环境/子代理/后台任务并入会话属性）；修复长标题 hover 覆盖尾部按钮；按 Codex 指南更新设计令牌（三区宽度、46/36/40/30/28 行高、13/14px 字体与爬升圆角、3 层浮层阴影与菜单毛玻璃）。见 `docs/prd/v0.71.0_Hola入口收敛与Codex风格优化.md`。
- v0.72.0 第三方登录、邮箱校验与用户中心：`core_users` 启用 `email_verified_at` 并扩展个人资料字段，新增 `core_email_verifications` / `core_oauth_identities` / `core_oauth_tickets`（MySQL/SQLite/D1 三端同步）；注册不再签发 token，须经 6 位验证码或验证链接校验后登录，换邮箱同样需校验；Google/GitHub OAuth 登录注册、身份归并与绑定解绑，回调经一次性 ticket 换取登录态；新增 `apps/ucenter`（`ucenter.colamuse.com`，端口 5177）个人中心网站，管理用户名、邮箱、GitHub 地址、所在国家、工作/教育经历、个人详情与第三方绑定；Hola 登录/设置入口同步接入。见 `docs/prd/v0.72.0_第三方登录邮箱校验与用户中心.md`。
- v0.72.1 修复注册邮箱验证码流程：注册改为「先 `/auth/email/code` 发 6 位码（不建号、60 秒冷却）→ 提交用户名/邮箱/密码/验证码到 `/auth/register`」，后端仅校验同一邮箱最新验证码，通过后才创建已验证账号；移除注册页「验证邮箱」Tab 与第三方登录按钮。见 `docs/prd/v0.72.1_修复注册邮箱验证码流程.md`。
- v0.72.2 修复注册页视觉、实时置灰与真实邮件投递：移除登录卡片 JS 固定高度测量消除注册按钮后空白、修复移动端 GitHub 按钮溢出边框、发送验证码按钮实时校验全部前置条件并置灰、新增 Node SMTP 投递驱动并在 console 模式明确提示日志投递、删除「仅最新一条验证码可用」文案。见 `docs/prd/v0.72.2_修复注册页视觉与邮件投递.md`。
- v0.72.3 修复注册 Tab 右侧空白：登录卡片 `.tabs` 从遗留的 3 列改回 2 列等分，补充移动端几何回归断言与外部服务配置清单。见 `docs/prd/v0.72.3_修复注册Tab等分布局.md`、`docs/setup/外部服务配置清单.md`。
- v0.72.4 修复 OAuth 登录冲突：第三方已验证邮箱命中存量未验证账号时自动激活、清空预置密码并绑定后登录（修复 GitHub EMAIL_NOT_VERIFIED）；`.env` 中 Google Client ID 去除误带的 `ID` 前缀后重启 Server 修复 invalid_client。见 `docs/prd/v0.72.4_修复OAuth认领未验证账号与GoogleClientID.md`。
- v0.72.5 修复 OAuth 经代理访问与网络异常：Server 的 `dev`/`start` 启用 `NODE_USE_ENV_PROXY=1` 让 Node fetch 遵循 `HTTPS_PROXY`（修复本机代理访问 Google 回调 `500 INTERNAL_ERROR`）；OAuth 请求经 `providerFetch` 把网络失败转为 `502 OAUTH_EXCHANGE_FAILED`。见 `docs/prd/v0.72.5_修复OAuth经代理访问与网络异常处理.md`。
- v0.72.6 登录 target 跳转与关闭邮箱注册：Hola/ucenter 登录页支持白名单 `target` 落地地址（含 OAuth 记忆），Hola 退出后登录页 URL 自动携带 `target=Hola个人页面地址`；侧栏账户菜单与设置抽屉新增「个人中心」入口；两端登录页「注册」Tab 置灰禁用不可切换。见 `docs/prd/v0.72.6_登录target跳转与关闭邮箱注册.md`。
- v0.72.7 注册 Tab 文案明确提示暂未开放：置灰的注册 Tab 文案改为「注册（暂未开放）」，版本同步 `0.72.7` 用于 Cloudflare 部署与 GitHub Release 构建。见 `docs/prd/v0.72.7_修复注册Tab文案.md`。
- v0.72.8 修复 ucenter 深链接 404：`apps/ucenter/wrangler.jsonc` 增加 `not_found_handling: "single-page-application"`，修复线上 `/auth/callback`、`/profile`、`/verify-email` 404；补充 wrangler 配置回归单测与 GitHub 生产回调说明。见 `docs/prd/v0.72.8_修复ucenter深链接404与生产OAuth回调说明.md`。
- v0.73.1 修复 D1 迁移空语句：`0004_hub.sql` 去除 `;;`，补充迁移文件回归单测与版本同步。见 `docs/prd/v0.73.1_修复D1迁移空语句.md`。
- v0.73.2 修复 Hola 桌面端 OAuth 登录跳转到个人中心：
  - Server OAuth state 增加签名 `app`（`hola|ucenter`），`/auth/oauth/:provider/start` 接受 `app=hola`，
    回调按 `HOLA_PUBLIC_URL` 落到 `hola.colamuse.com/auth/callback#ticket=...`；ucenter 默认行为不变。
  - Hola `oauthStartUrl` 固定携带 `app=hola`；OAuth 票据兑换后按 `remembered target > query target > 回调 redirect > /`
    落到 Hola 首页，并清理回调 URL 中的票据与 `redirect`。
  - 桌面端新增 `apps/hola/src-tauri/src/oauth_navigation.rs`：Tauri `on_navigation` 插件拦截外部
    `/auth/callback` 并改写到应用自身 origin 根路径，让桌面统一版与 Hola Online 在 WebView 内完成票据兑换。
  - 新增生产验证脚本 `apps/hola/scripts/verify-production.mjs`、`.github/workflows/production-smoke.yml`
    与 `verify:production:online|release` 命令；`AGENTS.md` 强制缺陷修复后补自动化测试、每次迭代验证增量/存量缺陷、
    覆盖 Online 与桌面版本，并在 GitHub 桌面发布与 Cloudflare 部署后验证生产桌面版与在线版。
  - 见 `docs/prd/v0.73.2_修复Hola桌面端OAuth跳转个人中心.md`。
- v0.73.3 修复生产验证 Release 统一版资产命名与 Cloudflare Bot 拦截：
  - `verify-production.mjs` 的 `expectedReleaseAssets` 统一版改为 Tauri 实际产物
    `Hola_<version>_{aarch64.dmg,amd64.deb,x64-setup.exe}`，Online 版仍为 `Hola-Online_<version>_...`。
  - `production-smoke.test.ts` 对 6 个资产名做字面量断言并新增拒绝旧连字符命名回归用例；
    `desktop-release.test.ts` 使用真实 Tauri 夹具并校验收集产物与验证期望完全一致（修复前失败、修复后通过）。
  - 关闭 `colamuse.com` 的 Bot Fight Mode（`fight_mode:false`），避免 GitHub Actions runner 访问生产域名
    被 403；`deploy/cloudflare.md` 同步约束与部署后验证流程。
  - 见 `docs/prd/v0.73.3_修复生产验证资产命名与Bot拦截.md`。
- v0.73.0 P0 核心闭环（Hub 官方验证平台与四场景模版）：新增 `apps/hub`（`hub.colamuse.com`，目录/发布/审核台/需求看板与 Worker 同源反代）、`hub_*` 八表与 `hola_templates`（MySQL/SQLite/D1 三端迁移 `0019`/`0004_hub.sql`）、`/hub/*` 路由与 `widgets/hub/*`（manifest 校验、密钥占位、SSRF 拦截、审核状态机、一键安装/升级/卸载复用 `hola_*` 管线、需求池与投票评论、四场景内置模版与一键起会话）；Hola 扩展管理新增「Hub」页签、四场景工作台与模版入口，官网/ucenter 新增 Hub 入口。见 `docs/prd/产品架构总设计.md`、`docs/prd/P0_P1落地规划.md` 与 `docs/prd/v0.73.0_Hub管理平台.md`。
- v0.69.1 修复 Hola 快捷键无法使用：快捷键匹配与录制优先使用物理按键 `code`，兼容 macOS Option 改写 `event.key`；移除输入框聚焦时对带修饰键快捷键的拦截并忽略长按重复；见 `docs/prd/v0.69.1_修复Hola快捷键无法使用.md`。
- v0.69.2 修复 Hola 云端个人工作目录与注册 503：新增 `hola_workspaces`（D1）持久化每用户个人目录 `/workspaces/<ownerId>`、
  工作目录与会话默认目录，`/openbot/fs/directories` 支持列举与新建，云端项目/会话路径按个人目录隔离校验，
  文件浏览/终端在边缘返回 `400 WORKSPACE_CLOUD_UNSUPPORTED`；密码新哈希改为 WebCrypto `PBKDF2-SHA256`
  （Worker 与 Node 通用，存量 Argon2id 经 `hash-wasm` 兼容校验并在登录后重哈希）修复注册/登录 503；
  前端错误文案按错误码优先映射；见 `docs/prd/v0.69.2_修复Hola云端工作目录与注册失败.md`。
- v0.68.2：Manager v0.66.6–v0.66.11 视觉/交互修复与 v0.66.5 草稿切换模型合入 v0.68.1 主干，保留 Skills/MCP 市场能力，全仓统一版本 0.68.2；见 `docs/prd/v0.68.2_合入Manager视觉与权限优化.md`。
- Manager v0.66.11 权限页签去重与页面视觉优化：`pageHead` 收紧为无底边单行标题（中性图标 + 标题 + 竖线副标题）；权限管理移除页内 Tabs（桌面走侧栏三级菜单、移动端走顶部二级导航）；新建角色/角色清单复选框与首行文字顶对齐、权限码弱化；会话详情改为标题摘要 + 四列统计条 + 固定标签宽度字段表（时间不折行），预览元信息支持整行换行；首页改为头像身份区 + 双列/单列元信息；主题设置改为「颜色/尺寸/风格」紧凑字段行与限高 JSON 区；见 `docs/prd/v0.66.11_修复Manager权限页签重复与页面视觉优化.md`。
- Manager v0.66.10 全端视觉与多屏适配：关闭 Antd 表头竖向分隔线；6 个列表页在 `<=1023px` 使用紧凑列（手机/平板隐藏次要信息列，操作列为 36px 图标按钮固定右侧）；会话/运营商看板 `<=1023px` 取消固定列宽与横向滚动、手机指标卡双列并隐藏截断提示、筛选框 `<=900px` 全宽；移动端设置抽屉改为底部面板（菜单自适应高度、主题编辑 `85dvh` 滚动）；逐页完成 1440/820/390 三视口截图审计；见 `docs/prd/v0.66.10_修复Manager全端视觉与多屏适配.md`。
- Manager v0.66.9 修复首页布局：恢复 `.panelBodyPadded` 20px 内边距并把 `h2/h3.sectionTitle` 锁定为 16px（避免 Antd 28px 覆盖）；个人中心 `max-width: 960px` 居中、页面头与卡片同轴，角色/权限分组展示计数与空态，账号 ID 单行省略；见 `docs/prd/v0.66.9_修复Manager首页布局与内边距.md`。
- Manager v0.66.8（阶段 3 交互反馈与移动端信息密度）：`PageToolbar` 移动端折叠筛选（筛选 N 计数/清空筛选），用户黑名单、管理员启停、运营商启停统一 Popconfirm + 行级 pending；运营商/角色/管理员弹窗字段级 `validateStatus/help`；`TableEmpty`/`RetryAlert` 空态与重试、资料页 Skeleton、表格 `tabular-nums`；见 `docs/prd/v0.66.8_修复Manager交互反馈与移动端信息密度.md`。
- Manager v0.66.7（阶段 2 设计系统与弹层一致性）：间距恢复 4px 网格并删除重复 `--fs-md`；Antd** 映射表面/边框/文字/字体/阴影令牌**；运营商/角色/管理员弹窗统一 `Modal footer`，会话预览移除双层滚动；主题编辑器增加实时预览、对比度警示、重置确认，`applyDocumentTheme` 按 `fontSize` 同步 `--fs-*`；见 `docs/prd/v0.66.7_修复Manager设计系统与弹层主题一致性.md`。
- Manager v0.66.6（阶段 1 可读性与移动端操作列）：对比度令牌与 Antd 对比度/`fontSizeSM` 令牌达标；分区标题 `h2`/设置面板 `h3`；路由同步 `document.title` 并提供 skip link；全量搜索/筛选控件补齐可访问名称；用户/会话日志/运营商/管理员/角色操作列移动端 `fixed: 'right'` 图标按钮 36px 触控热区；见 `docs/prd/v0.66.6_修复Manager可读性与移动端操作列.md`。
- Hola v0.66.5 修复新建会话草稿态无法切换模型：`useSessionData` 维护 `draftModel`，`chooseModel` 在 `selectedId === null` 时更新草稿并提示，`sessions.tsx` 回填模型/推理标签，首次发送经 `newSessionModelDraft` 把供应商、模型、推理等级与上下文/输出上限写入 `POST /sessions`；见 `docs/prd/v0.66.5_修复Hola新会话无法切换模型.md`。
- Hola 前端自 v0.10.0 起**移除 Tailwind**：UI 统一为 **CSS Modules + 全局设计令牌**（`apps/hola/src/widgets/ui/*.module.css`，
  令牌在 `src/common/styles/{tokens,base,layout}.module.css`）。仍在用 shadcn 风格的组件 API，但类名由各组件自己的
  `*.module.css` 声明，禁止再写工具类。Manager 已按同一规则迁移（见下方样式规则）。
  加载指示器（Spinner / Skeleton / 运行中圆点）标记 `data-motion-essential`，`prefers-reduced-motion`
  下仍保留动画；全局启动、登录提交与面板 loading 不得使用静态图或静止点。
- Hola v0.6.0 首页改为现代 AI 工作台（`apps/hola/src/pages/sessions/*`）：264px 可折叠侧栏（品牌、新对话、
  会话搜索、项目分组、账户），正文限宽居中；输入区是一体化圆角卡片，附件/模型/发送/停止都在卡内；
  助手消息直接铺在画布上，右侧属性改为按需抽屉。设置抽屉含用户中心、外观主题（明暗 / 主题色 / 字号 /
  圆角 / 密度）、供应商、模型管理、扩展、程序与关于；偏好存 `colax.hola.preferences.v1`，
  会话展示存 `colax.hola.session-view.v1`。模型管理按供应商分组统管启停、输入类型
  （`hola_ai_provider_models.enabled` / `modalities`）、容量与单价（USD / 1M tokens，落库于
  `input_price` / `output_price`）；目录价缺失时回填 `vendors.catalog.ts` 的静态报价，用户编辑后以库内值为准。
  「关于」页集中展示版本、部署形态（web / docker / desktop）与 `/healthz` 服务器连接状态及地址，
  顶栏不再保留连接圆点。
- 输入区的模型选择器是向上展开的浮层（总宽 450px）：右侧模型列表按模型名/供应商搜索，左侧展示悬停模型的
  名称、供应商与支持类型（名称固定单行高度，避免悬停切换闪动），下方用选择器覆盖当前会话的
  `model` / `reasoningEffort` / `contextWindow` / `maxOutput`（落库于 `hola_sessions` 同名列），
  不再使用弹窗或手输 token；会话级参数优先于模型目录与供应商默认值，并参与 `chatRouteKey`，变化时重建运行时。
- 供应商目录只有一个数据出口 `pages/sessions/module/data/provider-store.ts`：会话输入区、设置的供应商与
  模型管理都订阅同一份 store，探测/保存/删除后统一 `refreshProviders()`，避免模型数量不一致。
- **会话页内置 AI 对话**（不跳转 Harness Web）：Server 在 `servers/widgets/chat/*` 为会话按需拉起
  `dsh --profile sdk`，经 JSON-RPC 驱动并用 SSE 流式转到 Hola，聊天记录写 `hola_session_events`
  （`chat/user` / `chat/assistant` / `chat/reasoning` / `chat/tool-call` / `chat/tool-result` / `chat/stop`）。
  会话页顶部的「对话 / 轨迹」切换复用 `GET /sessions/:id/events`，前端在 `pages/sessions/lib/trajectory*.ts`
  投影为按轮次/步骤组织的账本（时间线、折叠、搜索、参数/结果/计时详情），不新增后端接口；
  `hola_session_events.created_at` 为 `timestamp(3)`，工具耗时按毫秒计算。
  对话侧由 `widgets/lib/chat-turns.ts` 投影为「过程组 + 阶段回复」：保留模型真实顺序，过程组按工具类别
  汇总并默认收起，回复始终可见；`ChatTool.finishedAt` 由 `listChatMessages` 从结果事件补齐，用于工具耗时。
  SDK 只回持久事件，正文/思考的逐字增量由 Host 插件 `chat-stream-bridge` 订阅 `agent/assistant-stream`
  后经 stderr 标记转发，Server 转成 `assistant-delta` / `reasoning-delta`；最终持久消息到达时收口去重。
  会话状态/模型/时间/副标题只从 `pages/sessions/lib/session-content.ts` 取，列表、页头、属性抽屉与设置
  不得各自格式化；模型标签优先使用供应商的用户命名（如 `OpenCode · gpt-4o-mini`）。
  运行时状态由 `servers/widgets/chat/chat-status.ts` 维护：进程内 running/失败 + `chat/error` 事件跨重启恢复，
  `/sessions` 在路由层统一装饰 `runtimeState` / `lastError`；列表流式期间每 2.5 秒刷新一次。
  首条用户消息后由 `servers/widgets/chat/title.service.ts` 用 AI SDK `generateText` 异步生成标题，
  `HOLA_AUTO_TITLE=false` 可关闭；仅覆盖首句自动标题，不覆盖手动重命名。
  用户在 `/openbot/providers` 配置的默认/最高优先级供应商会覆盖
  `OPENBOT_CHAT_*` 环境路由；密钥 AES-256-GCM 加密存 `hola_ai_providers.api_key_cipher`，接口只写不读。
- v0.28.0 起对话交互补齐：输入区 `/` 斜杠命令补全与 `session/query` 路由、command/approval/subagent
  语义 notice 卡片（上下文压缩过程不进入对话流，仅失败时提示）、顶层 `subagent.started` / `subagent.finished` 活动徽标、zh/en 基础 i18n 与语言偏好、
  本地 steering 队列，以及消息右键复制/引用；设置抽屉新增「对话能力」分区说明命令与审批策略。
- v0.29.0 起前端具备客户端插件内核：`widgets/plugins` 提供类型化贡献点、注册表与 React hook，
  `pages/sessions/plugins/` 注册侧栏面板、会话行菜单、设置分区、斜杠命令与消息右键菜单；
  `App` 通过 `PluginProvider` 注入。会话页拆出 `SessionSidebar` / `SessionDialogs` /
  `useWorkspaceShell` / `useSessionPolling`，`chat-frame.ts` 承接 SSE 帧合并，Server 侧
  `chat.notices.ts` / `chat.content.ts` / `chat.history.ts` 承接原 `chat.service.ts` 的辅助职责。
- v0.30.0 起命令平台落地：Server 通过 `GET /openbot/chat/commands` 暴露 DSH 内置命令目录，
  `streamChat` 只把已知命令交给 `session/query`，未知命令返回 `CHAT_UNKNOWN_COMMAND` 且不降级为提示词；
  客户端命令贡献带 `kind`（execute / action / popupSelect），`/model` 与 `/permission` 使用选择器，
  `useChatCommands` 合并本地贡献与 Host 目录。
- v0.31.0 起输入区支持 `@` 文件/目录/会话引用（`lib/input-references.ts`、`useReferenceCandidates`，
  目录可下钻，会话行为稳定 token `@session:<id>` 并支持拖入输入区）；`/` 菜单合并已启用技能与命令，
  `streamChat` 的未知命令分支可解析用户技能并通过 `chat/notice`（`kind=skill`）写 Instructions 卡片，
  技能指令展开后作为 prompt 发送；SSE error 帧保留 `AppError` 稳定错误码。
- v0.32.0 起交互式审批：`chat.approvals.ts` 管理待审批生命周期（2 分钟超时/回合取消 fail-closed），
  `JsonRpcTransport` 支持异步 Host 请求处理器；`GET/POST /openbot/chat/sessions/:id/approvals` 读取与提交决定，
  SSE 增加 `approval-requested` / `approval-resolved` 帧；前端 `useChatApprovals` 恢复未决审批，
  `ApprovalPanel` 在待审批时接管输入区。
- v0.33.0 起代理提问：`chat.questions.ts` 管理待回答提问（选项/补充文本/跳过批量提交、2 分钟超时放行 Host
  但保留补答、延时续期、回合取消清理）；`GET/POST /openbot/chat/sessions/:id/questions` 提供读取、回答与 hold；
  SSE 增加 question-* 帧；前端 `useChatQuestions` + `QuestionPanel` 与输入区并存，草稿存
  `colax.hola.question-drafts.v1`。
- v0.34.0 起支持权限预设（只读/工作区可写/完全访问）：`hola_sessions.permission_preset` 持久化，
  创建/更新接口接受 `permissionPreset`，`/permission <preset>` 成功后同步落库；偏好新增
  `defaultPermission`；输入区权限 chip 与设置默认权限切换，完全访问需二次确认。
- v0.35.0 起 Plan 模式：`hola_sessions` 增加 `plan_mode` / `plan_document` / `plan_status`（迁移 0009）；
  `/plan` 命令由 Server 本地处理并持久化，计划模式下助手回复保存为待审阅文档；
  `POST /sessions/:id/plan/mode` 与 `/plan/decision` 管理开关与审阅；右侧栏新增计划标签与批准/驳回/忽略操作。
- v0.36.0 起 Goal 目标：`hola_sessions` 增加 `goal_text` / `goal_status`（迁移 0010）；`PUT/DELETE /sessions/:id/goal`
  与 `/goal/status` 管理目标；`/goal` 命令本地处理并持久化消息/notice，活跃目标通过 `withGoalContext` 注入提示词；
  输入区上方 `GoalPanel` 支持编辑、暂停/继续、清除。
- v0.37.0 起附件真正上传：`hola_session_files` 表（迁移 0011）保存 base64 内容，`POST /sessions/:id/files`
  与 `GET /sessions/:id/files/:fileId/content` 提供上传与鉴权读取；消息附件引用写入 `chat/user` 事件并进入历史，
  前端草稿显示缩略图、发送时上传（失败保留草稿可重试）、消息图片走鉴权 object URL 与灯箱，
  当前模型不支持图片时拒绝图片附件。
- v0.38.0 起消息反馈：`chat.feedback.ts` 读写 `chat/feedback` 日志事件（不进入 `/messages` 历史与模型上下文），
  `GET/POST /openbot/chat/sessions/:id/feedback` 提供列表与提交；最终回复 action strip 增加赞/踩，
  `FeedbackDialog` 支持评分切换、分类与说明；裸 `/feedback` 客户端打开弹窗且不发消息。
- v0.39.0 起交付物：`chat.deliverables.ts` 从写/编辑/交付类工具调用统计变更与交付文件，回合结束写
  `chat/notice`（`kind=deliverables`）；`DeliverablesCard` 展示路径与增删行数，点击文件或正文行内代码
  文件引用在右侧栏打开审阅。
- v0.40.0 起子代理活动：subagent notice 带 `subagentId`，`GET /openbot/chat/sessions/:id/subagents`
  聚合 started/finished 为最新状态列表；前端 `useSessionSubagents` 拉取并在会话属性抽屉「子代理」分区展示。
- v0.41.0 起会话面板与后台任务：`chat.jobs.ts` 聚合 job/background 工具事件为后台任务
  （状态/耗时/输出），`GET /openbot/chat/sessions/:id/jobs` 提供列表；页头新增会话面板开关，
  `SessionPanel` 展示环境、子代理与后台任务分区，`useSessionJobs` 在消息变化/运行中刷新。
- v0.42.0 起快捷键体系：`lib/shortcuts.ts` 管理动作目录、默认键位与 `colax.hola.shortcuts.v1` 覆盖，
  `useSidebarShortcuts` 读取生效键位并支持 `⌘/`；`ShortcutsDialog` 提供搜索、录制、冲突提示、恢复默认与
  固定输入动作只读展示，会话头「更多操作 → 快捷键」也可打开。
- v0.43.0 起设置新增「通用」分区（`GeneralPanel`）：连接状态探测与重新检测、首次引导
  （`colax.hola.onboarding.v1`）与部署版本信息；分区仍由 `settings.section` 插件贡献点驱动。
- v0.44.0 起右侧栏工作台：`searchWorkspace` / `readWorkspaceRaw` 提供工作区全文搜索与媒体原始字节
  （`/workspace/search`、`/workspace/raw`，路径限定工作区内）；文件视图支持搜索结果打开预览，
  Markdown 按文档渲染、图片/PDF 走鉴权 blob 预览。
- v0.45.0 起右侧栏内嵌浏览器：`lib/browser-url.ts` 校验并规范化 http/https 地址（拒绝危险协议与凭据），
  右侧栏「浏览器」标签提供前进/后退/刷新与沙箱 iframe（不注入宿主权限）。
- v0.46.0 起支持会话分叉：`POST /sessions/:id/fork` 事务复制元数据、事件历史、上传文件与附件并重映射文件 id；
  会话行菜单新增「分叉会话」动作，分叉后刷新列表并选中副本。
- v0.47.0 起支持自动化任务：`hola_automations` / `hola_automation_runs` 表（迁移 0012），
  `/openbot/automations` 提供列表/创建/更新/删除/手动触发，应用内 30 秒扫描到期任务并记录运行；
  设置抽屉新增「自动化任务」分区，可创建规则、立即运行、暂停/恢复与删除。
- v0.48.0 起右侧栏新增终端：`POST /sessions/:id/workspace/terminal` 在会话工作区内执行非交互 shell 命令
  （15 秒超时、64KB 输出上限、委托 `realpath` 限制越界目录），返回 stdout/stderr/退出码/耗时；
  右侧栏「终端」标签支持命令历史、输出与退出码展示，切换会话重置。
- v0.49.0 起支持会话置顶：`hola_sessions.pinned`（迁移 0013），`PATCH /sessions/:id` 接受 `pinned`，
  列表按 `pinned DESC, updatedAt DESC` 排序；仅切换置顶不改写 `updatedAt`，行菜单新增「置顶会话 / 取消置顶」，
  客户端分组同步置顶优先。
- v0.50.0 起扩展管理插件市场升级为插件中心：`pages/assets/lib/plugin-catalog.ts` 提供目录版本/作者/权限/
  动态配置字段与校验；Plugin 页签支持搜索分类、带配置表单的安装、回填配置编辑、启停开关与确认卸载，
  配置存于 registry Skill `config`；已安装插件不再混入 Skills 列表。新增插件目录单测、registry 配置 API 测试
  与插件市场 Playwright 用例。
- v0.51.0 起支持会话导出：`GET /sessions/:id/export?format=markdown|json` 循环读取全部聊天事件，
  按归属校验后输出 Markdown 或结构化 JSON（含标题、元数据、计划、思考、工具、通知与交付物）并带下载头；
  会话头与会话行菜单新增「导出会话」弹窗（格式切换、预览、复制、下载），`/export [markdown|json]` 为本地命令。
- v0.52.0 起支持消息编辑重发：`POST /sessions/:id/branch` 以 `chat/user` 事件为锚点，
  通过共享 `session.clone.ts` 复制锚点前的历史、上传文件（重映射 id）、附件与成员到新分支会话，
  源会话保持不变；Hola 用户消息新增「编辑消息」入口，原消息位置展开编辑框并可取消/重新发送，
  提交后选中分支并流式发送编辑后的文本（不消耗输入框草稿）。
- v0.53.0 起支持会话搜索：`GET /sessions/search?q=...` 按标题与聊天消息内容全文搜索，
  结果附带 `searchMatch` 命中片段；Hola 侧栏搜索框防抖请求服务端并按消息内容过滤会话。
- 未指定目录的会话在 `HOLA_SESSION_WORKSPACE_ROOT`（默认 `<repo>/.dsh/workspaces`）下拥有专属目录；
  `DELETE /sessions/:id` 与 `POST /sessions/batch-delete` 都只软删除数据库行（`deleted_at`）并清理该托管
  目录，绝不删除用户自选的项目目录。
- Server 侧还有 `servers/widgets/openbot/*`（assets / projects / providers / tasks / resources）与
  `servers/widgets/session`（扩展配置）；`hola_skills` / `hola_mcp_servers` / `hola_agents` 表由 `/openbot/assets/*` 使用。
  M3 最小映射已落地：`listSessions` 会把 `dsh_sessions` 中归属当前用户的 Harness 会话同步到 `hola_sessions`
  （id 去掉 `session-` 前缀），使其在产品列表可见；完整运行时绑定/回放仍待后续迭代。
- `core_audit_logs` 已被管理端写操作使用（`/manager/audit-logs` 可查）。
- 产品层 `/sessions` 读写的是 `hola_sessions` / `hola_session_events`；Harness 会话在
  `dsh_sessions` / `dsh_session_events`。M3 最小映射已把归属当前用户的 Harness 会话同步到产品列表；
  完整运行时绑定与回放仍待后续迭代，不要假设所有 Harness 会话都能在产品页继续对话。
- `INTERNAL_API_TOKEN` 只有 schema 定义，未被使用。
- 桌面端已完成打包验证：`apps/hola/src-tauri` 的 `bundle.active: true`，图标齐全，
  `pnpm --filter @colax/hola build:desktop` 可生成 `.app` 与 `.dmg`（v0.53.0 验证通过）。
  本机 Rust 已升级到 stable `1.100.0`（满足 Tauri 2 的 >= 1.77.2）；`dev:desktop` / `build:desktop`
  脚本已定义，打包前仍需补图标并开启 `bundle.active`。

## 命令（在仓库根执行）

```sh
pnpm install                    # Node >=24.9、pnpm 12；.npmrc 有 engine-strict
pnpm infra:up                   # MySQL 8.4 + Redis 7 + nginx（infra/docker-compose.yml）
pnpm --filter @colax/server db:seed   # 迁移 + 种子；根目录没有 db:seed 别名
pnpm dev                        # 只启动 Server（tsx watch，http://127.0.0.1:3000/healthz）
pnpm --filter @colax/manager dev # Manager Web（Vite，http://127.0.0.1:5174/）
pnpm --filter @colax/hola dev    # Hola Web（Vite，http://127.0.0.1:5175/）
pnpm --filter @colax/website dev # 官网（Vite，http://127.0.0.1:5176/）
pnpm --filter @colax/hola build:desktop        # 统一桌面版（本地运行时 + 云/本地双模式）
pnpm --filter @colax/hola build:desktop:online # 在线版桌面端（云端模式，不打包本地运行时）
```

质量门（CI 顺序就是这套）：

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm --filter @colax/server db:seed
pnpm test
pnpm build
```

单包 / 单文件：

```sh
pnpm --filter @colax/server test -- tests/method/servers/widgets/session/session.test.ts
pnpm --filter @colax/hola-account test -- test/hop.test.ts
pnpm --filter @colax/server typecheck
pnpm --filter @colax/manager typecheck
pnpm --filter @colax/hola-account build
pnpm --filter @colax/session-persistence-mysql test   # 没有 TEST_DATABASE_URL 时整组 skip
pnpm --filter @colax/hola test:ui:install             # 首次安装 Playwright Chromium
pnpm --filter @colax/hola test:ui                     # 需先起 3000 + 5175
```

数据库迁移（改 `apps/server/src/servers/common/database/schema.ts` 后）：

```sh
pnpm db:generate                          # 生成 apps/server/drizzle/*.sql + meta，必须提交
pnpm db:migrate                           # drizzle-kit migrate
pnpm --filter @colax/server db:studio     # 根目录没有 db:studio 别名
```

### 本地 Harness（登录门 + 每用户 Host）

默认路由走真实 DeepSeek 网关，启动登录门前请提供 `DEEPSEEK_API_KEY`：

```sh
DEEPSEEK_API_KEY=sk-... \
DSH_HOME=$PWD/.dsh DATABASE_URL='mysql://colax:colax@127.0.0.1:3306/colax' \
  pnpm dsh --profile web --no-open --host 127.0.0.1 --port 4517
```

stdout 会打印 `dsh web: http://127.0.0.1:4517/?token=...`。浏览器**第一次**必须用带 `?token=` 的地址进入；
裸 `4517/` 在拿到 `dsh-auth-*` Cookie 之前只会返回 401。Cookie 存在 `.dsh/.credentials.yaml`，重启后仍有效。

走域名（`infra/nginx`）时再加两条约束：

- 登录门与每个用户 Host 都要 `--trusted-host <域名>`，否则 `/api` 的 browser-trust fence 返回 403。
  Server 通过 `COLAX_DSH_TRUSTED_HOSTS`（逗号分隔，读根 `.env`）给用户 Host 追加该参数。
- **`DSH_*` 不能写进仓库根 `.env`**：dsh 自己也会读这个文件，并拒绝由 `.env` 提供的 `DSH_*`。
  所以 Server 侧的这类配置用 `COLAX_DSH_*` 前缀。
- 域名下 `GET /` 由 nginx 按 `colax.auth.v1` 调 `/hosts/route` 选端口，不再跳 `127.0.0.1:<port>`；
  每个 Host 自己的 `dsh-auth-*` Cookie 靠 URL 里的 `?token=` 在同域名下 bootstrap 一次。

## 环境与端口

| 项              | 值                                                                                 |
| --------------- | ---------------------------------------------------------------------------------- |
| Server          | `127.0.0.1:3000`（`HOST`/`PORT` 可覆盖）                                           |
| Manager Web     | `127.0.0.1:5174`（Vite，`VITE_API_BASE` 指向 Server）                              |
| Harness 登录门  | `127.0.0.1:4517`（`DSH_PORTAL_URL`，也是 `hola-host` 的 `portalUrl`）              |
| 每用户 Host     | 随机回环端口（`--port 0`），`DSH_MAX_HOSTS` 默认 16；域名下由 nginx 按 Cookie 反代 |
| Hola 本地域名   | `local.hola.colajs.com`（需 hosts + `infra/nginx`，见其 README）                   |
| Hola 本地 nginx | `127.0.0.1:80`（容器 `colax-nginx`，`pnpm infra:nginx:up`）                        |
| 官网本地端口    | `127.0.0.1:5176`（Vite `@colax/website dev`）                                      |
| MySQL / Redis   | `3306` / `6379`（compose 容器 `colax-mysql`、`colax-redis`）                       |

- **MySQL 是硬依赖**；Redis 不可用时限流会退回进程内计数（`lib/rate-limit.ts`），本地不必强求。
- 环境变量优先级：**进程环境 > 根 `.env`**。`apps/server/.env` 不会覆盖根 `.env`
  （`env.ts` 用 `dotenv` 按数组加载，默认不 override；要临时改值请用命令行前缀）。
- 新增 Server 配置：改 `apps/server/src/servers/common/libs/env.ts` 的 zod schema，并同步 `.env.example`。
  只有 `host.service.ts` 里显式透传的变量才会进入每用户 Host 进程（例如 `COLAX_DEFAULT_*`）。
- CORS：非 production 额外放行任意 `http://(127.0.0.1|localhost):<port>`（因为每用户 Host 端口随机）。
  不要为了“收紧”删掉它；生产态由 `CORS_ORIGINS` 白名单控制。

## 真实入口与请求流

```
apps/server/src/index.ts
  └─ servers/biz/app.ts                   (helmet/cors/错误处理 + onClose 清理)
       ├─ servers/common/router/health.ts  (/healthz、/readyz)
       └─ servers/biz/routes.ts            (统一注册路由 + 全局鉴权中间件)
          ├─ servers/biz/router.ts         (API_ROUTES：全部路径前缀与子路径的唯一事实源)
          ├─ /auth/*            biz/hola/auth/auth.routes.ts
          ├─ /me                biz/hola/auth/account.routes.ts
          ├─ /sessions/*        biz/hola/session/session.routes.ts  ← 产品层会话（hola_*）
          ├─ /hosts/ensure      biz/hola/host/host.routes.ts         ← 每用户 Host 启动器
          ├─ /hosts/route       biz/hola/host/host.routes.ts         ← nginx auth_request 取用户 Host 端口
          ├─ /manager/auth/*    biz/manager/auth.routes.ts          ← 认证 + /me
          └─ /manager/users|roles|permissions|managers|audit-logs
                                biz/manager/admin.routes.ts         ← 管理端业务（RBAC + 审计）
```

### Server 目录分层（`servers/` + 平行 `tests/`）

```
apps/server/src/servers/
├─ common/{libs,router,database}   # 跨服务共享（公共库、健康探针、数据库）
├─ biz/{hola,manager}              # 业务入口，按产品分组：app/routes/auth-guard + <product>/<domain>/*
└─ widgets/<domain>                # 领域服务与共享 schema
apps/server/tests/{method,support} # 测试与测试支撑，镜像 servers/ 路径
```

- 依赖只能 `biz → widgets → common`；跨服务禁止直接 import，复用走 `servers/common/` 或 HTTP/RPC/MQ。
- `biz/<product>/<domain>/*.routes.ts` 只做校验、鉴权、编排与错误出口；重逻辑与 SQL 进 `widgets/<domain>`。应用组装在 `biz/app.ts`，健康探针在 `common/router/health.ts`。
- 全部 HTTP 路径集中定义在 `biz/router.ts` 的 `API_ROUTES`：`*.routes.ts` 只引用 `API_ROUTES.<group>.path`，`biz/routes.ts` 用 `mountRouteGroup` 按 `prefix` 显式挂载；禁止在路由模块中硬编码路径字符串。
- 单文件有效代码 ≤ 500 行，超限按内聚职责拆分；测试放 `tests/method/`，`servers/` 不得 import `tests/`。

Manager 前端是独立的 `apps/manager` Vite 应用，直接请求 `/manager/*`，用 `Authorization: Bearer`
（JWT，audience=`manager`）；登录态存在自己的 `colax.manager.session.v1` localStorage，
**与产品端 `colax.auth.v1` Cookie 完全无关**，不要混用或复用。

- 鉴权在 `plugins/auth.ts`：`authenticateUser` / `authenticateManager` / `requirePermission`。
  JWT 的 `audience` 区分 `user` 与 `manager`，两种令牌**不能混用**。
- **会话归属永远取 JWT 的 `sub`**，不接受 body/query 传入 `userId`；所有查询都带 `owner_id` 条件，
  他人会话按 404 处理。改任何 `/sessions` 代码时保持这个不变量。
- 刷新令牌是一次性轮换（存 hash）；access token 是短时 JWT。
- 每用户 Host：`host.service.ts` 用 `pnpm dsh --profile web --port 0` 拉起进程，
  `DSH_HOME=<repo>/.dsh/users/<userId>`，并把 `profiles` 目录软链到共享的 `.dsh/profiles`。
  Host 的 `COLAX_USER_SCOPE=<userId>` 同时决定 MySQL `user_id` 过滤和 `/api/colax/identity` 的返回值。
- **Server 重启（含 `tsx watch` 热重启）会杀掉所有已拉起的用户 Host**。浏览器停在旧端口时不会自动恢复；
  回到 `4517` 登录门重新进入即可。异常残留的 `--port 0` 进程会占满 `DSH_MAX_HOSTS`，报
  `HOST_CAPACITY` 时先清理它们。

## Harness 插件（`apps/hola/harness-plugins/*`）

| 包                           | 角色                                                           | 构建    |
| ---------------------------- | -------------------------------------------------------------- | ------- |
| `hola-brand`                 | client：占 `sidebar.brand.name` 渲染 “Hola”                    | esbuild |
| `hola-account`               | client：登录门 / 登录注册 / 退出 / Host 路由 / 密钥告警条      | esbuild |
| `hola-host`                  | Host：`/api/colax/identity` 与 `/api/colax/health` 凭据体检    | tsc     |
| `chat-stream-bridge`         | Host：把 `agent/assistant-stream` 增量经 stderr 转发给 Server  | tsc     |
| `session-persistence-mysql`  | Host：MySQL 会话日志（租约、批量提交、`userScope` 隔离）       | tsc     |
| `session-persistence-sqlite` | Host：本地 SQLite 会话日志（租约、批量提交、`userScope` 隔离） | tsc     |

硬规则（违反会静默坏掉或直接加载失败）：

1. **不 fork 上游、不改 `node_modules`。** `@deepseek-ai/dsh*` 固定 `0.2.2-rc.5`；升级需单独验证
   （ADR-0001）。客户端侧只通过 profile patch + 自研插件扩展。
2. client 插件的 `lib/client.js` **不是**普通 ESM，必须由 `scripts/build.mjs` 包成
   `window.__ModuleLoader__.load({ id, factory })`；不要绕过脚本直接用 tsc/esbuild 产物。
   `lib/`、`dist/` 都在 `.gitignore` 里 —— 改完插件源码先 `pnpm build`（或单包 build），再重启 `dsh`。
3. 覆盖上游已占用的槽必须 `priority: -1`。`hola-account` 只声明 `settings.launcher` 本体；
   **不要**再声明 `settings.launcher.notifications`（上游 launcher 已声明，重复必报
   `slot ... is already declared`）。
4. Host 侧 HTTP 路由用 `ctx.connection.fetch.register`，`path` 必须是 `/api` 之下的绝对路径
   （如 `/api/colax/identity`），并返回 disposer、放在 `ctx.effect` 里；`ctx.get('credentials')`
   可能为 `undefined`，要容错。
5. `.dsh/` 是 gitignored 的机器本地目录：profile patch、provider 凭据、每用户工作区都在里面。
   `.dsh/profiles/web/package.json` 用的是**绝对路径 `link:`** 指向本仓库，换机器/搬目录后必须重建。
   `host.service.ts` 找不到 profile 时会提示先跑一次 `pnpm dsh --profile web`。
6. 每用户 Host 的调试入口：`.dsh/users/<userId>/host.log`；凭据在
   `.dsh/users/<userId>/.credentials.yaml`。模型密钥目前是在 Host 设置里直接填的，**不是** `hola_ai_providers` 表。
7. 模型路由默认使用真实 DeepSeek 网关（`deepseek-official` / `deepseek-flash`）；
   可用 `COLAX_DEFAULT_PROVIDER` / `COLAX_DEFAULT_MODEL` 覆盖，密钥走 `DEEPSEEK_API_KEY`。

### 登录态与 Host 路由（最容易改坏的地方）

- **Cookie `colax.auth.v1` 是唯一事实源**（`127.0.0.1` 上跨端口共享）。`localStorage` 按 origin 隔离，
  不要再做兜底读取：登录门与用户 Host 会因此各认为对方“登录/未登录”，互相 `location.replace` 成死循环。
- 自动跳转写 `colax.route.v1`（记录 `from → to`）；15 秒内出现反向跳转或目标就是当前页时**拒绝跳转**，
  显示“重试 / 回登录页”。`submitAuth`、退出、重试都会 `clearHop()`。相关纯逻辑在
  `src/client/hop.ts`，改路由必须跑 `pnpm --filter @colax/hola-account test`。
- **每用户 Host 上永远不出现登录表单**：无会话 / token 失效 / 退出登录一律送回登录门，
  否则下一个账号的会话会写进当前 Host 的 `userScope`。
- `/api/colax/identity` 读不到时不要盲目跳转（用户 Host 与登录门的未知身份都表现为 `null`）。

## 数据归属

- Drizzle 管的表：`core_users`、`admin_managers`、RBAC（`core_roles` / `core_permissions` / `core_role_permissions` / `core_user_roles` / `admin_manager_roles`）、`core_refresh_tokens`、`core_operators`、`core_audit_logs`、`hola_sessions`、`hola_session_events`、`hola_session_files`、`hola_session_attachments`、`hola_session_agents`、`hola_ai_providers`、`hola_ai_provider_models`、`hola_skills`、`hola_mcp_servers`、`hola_agents`、`hola_workspaces`、`hola_projects`、`hola_tasks`、`hola_resources`、`hola_automations`、`hola_automation_runs`。表名必须遵循 `docs/database/00-naming-standard.md` 的 scope 规范（`core_` / `hola_` / `admin_` / `dsh_`）；改表走 `pnpm db:generate` + 提交 SQL，并同步 `d1/schema.sql` 与文档。
- `dsh_sessions` / `dsh_session_events` **不归 Drizzle**：由 `session-persistence-mysql`（云端）或
  `session-persistence-sqlite`（本地 SQLite）在挂载时自建。别往 `schema.ts` / `schema.sqlite.ts` 里加它们。
- `pnpm db:seed` 幂等，会先跑迁移；管理端种子账号来自 `SEED_MANAGER_*`。
- 测试会复用配置里的 `DATABASE_URL` 并对它跑迁移 + 种子；不要把测试指向共享/生产库。

## 测试的坑

- `apps/server` 的测试**不是**纯内存：`prepareDatabase()` 会跑迁移和种子，必须能连 MySQL。
- vitest 会把 `NODE_ENV` 设为 `test`，因此 `DSH_LAUNCHER=disabled`、日志关闭；
  `host.test.ts` 断言 `503 HOST_LAUNCHER_DISABLED`，不要在测试态尝试真的拉 Host。
- `session-persistence-mysql` 只有设置 `TEST_DATABASE_URL` 才会跑真实 DB 用例，否则整组 skip；
  它会建/删自己的 `session-mysql-test-*` 行。
- Server 测试自建 `@colax.*.test` 用户并在 `afterAll` 清理，不要依赖测试前的手工数据。
- `apps/server/tests/support/database.ts` 是测试入口；新增需要 DB 的测试沿用它。

## 约定与工具链

- 导入路径统一使用别名，禁止相对路径：Hola / Manager 使用 `@common/*`、`@pages/*`、`@widget/*`（Hola 测试另有 `@test/*`、`@root/*`，根级文件可保留 `@/*`）；Server 使用 `@common/*`、`@biz/*`、`@widget/*`、`@support/*`；`packages/contracts` 使用 `@contract/*`；Harness 插件使用 `@/*`。修改 `tsconfig` 的 `paths` 时必须同步 Vite / Vitest 的 `resolve.alias`；Server、Contracts 与 tsc 构建的 Harness 插件在 `build` 后通过 `scripts/rewrite-import-aliases.mjs` 将产物别名改写为相对路径，保证 Node ESM 可直接运行。
- Prettier：单引号、无分号、宽 100、尾逗号 all（`.prettierrc.json`）。`pnpm format` 会写文件。
- Oxlint：`style` 分类整体关闭；`oxc/no-async-endpoint-handlers` 故意关闭（Fastify handler 本来就 async）。
  不要“顺手修复”这两项。
- TypeScript 5.9.3：`apps/server` 与 Harness 插件用 `moduleResolution: NodeNext`，相对导入要写 `.js`
  后缀（如 `from './keys.js'`），即使源文件是 `.ts`；`apps/manager` 用 `Bundler`，**不要**加后缀。
- Hola 禁止引入 `antd` / `@ant-design/icons`，交互原语统一用 `@base-ui/react`（禁止 Radix UI），图标统一用 `lucide-react`；Manager 自 v0.61.0 起统一使用 `antd@6` + `@ant-design/icons@6`，禁止再引入 `@base-ui/react`、`lucide-react` 或自建 UI 组件库。修改 Manager antd 代码前先按官方 Agent 指引查询 `antd info/demo`，完成后运行 `antd lint ./apps/manager/src`。
- **Hola 不使用 Tailwind**：样式写在组件同名 `*.module.css` 中（语义类名 + 文件头），通过 `styles.xxx` 引用；
  跨组件复用的只有布局原语 `src/common/styles/layout.module.css` 与浮层共用样式 `widgets/ui/overlay.module.css`。
  颜色/圆角/间距/字号一律引用 `src/common/styles/tokens.css` 的变量，禁止在组件里写死色值或像素。
  暗色由 `data-hola-theme` 驱动、密度由 `data-hola-density` 驱动、字号与圆角分别由 `data-hola-font` /
  `data-hola-radius` 覆盖令牌，强调色由偏好写入 `--c-accent`，并派生 `--c-accent-soft` / `--c-accent-fg`。
- **Manager 样式规则（Ant Design v6）**：页面、表格、表单、弹窗、抽屉、菜单与图标统一用 Ant Design 组件；
  `common/config/antd-theme.ts` 把主题偏好映射为 `ThemeConfig`（darkAlgorithm/defaultAlgorithm、colorPrimary、
  fontSize、controlHeight 等），`ConfigProvider` + `AntdApp` 在 `App.tsx` 根节点注入；壳层/布局的 CSS Modules
  仅引用 `common/styles/{tokens,base}.css` 令牌，不承载组件视觉样式。Hola 继续使用 CSS Modules + 设计令牌。
- **单文件 500 行红线**：单文件有效代码（不含空行与注释）超过 500 行必须拆分——UI 进 `components/`、逻辑与纯函数进 `lib/`、带逻辑模块进 `module/`；目录内同样按「公共 / 业务 / 组件」分离，禁止传输、状态、UI、业务混写在一个文件。
- **API 层三层分离**：`widgets/api/lib/`（公共：http / auth-session / client）、`widgets/api/endpoints/`（业务：按域接口）、`widgets/api/api.ts`（组件：只聚合导出）。`decode`、`readAuth`、`writeAuth` 等与具体接口无关的能力放 `lib/`，不得留在 `api.ts`。
- 版本与变更：全仓单一版本号，根 `package.json` 为唯一事实源。`apps/*`（server/manager/hola）、`packages/config`、`apps/hola/harness-plugins/*` 的 `package.json`，以及 `src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 必须与根版本完全一致，禁止各包独立递增。**需求** bump minor（如 `0.13.0 → 0.14.0`），**缺陷** bump patch
  （如 `0.13.0 → 0.13.1`），破坏性变更 bump major；需求必须跑全量回归，缺陷必须先补一条修复前失败的
  回归用例。分支命名：需求 `feat_v0.<X>.0`、
  缺陷 `feat_v0.<X>.<Y>`，详见本文「开发流程强制要求」。合并到 `main` 前必须有 CI 自动化测试全绿，
  本地通过不能替代。详见 `docs/prd/v0.0.2_标准化规范.md` §16、§17（其中“各包独立递增”条款已作废，以本条为准）与
  `.github/pull_request_template.md`。
- `apps/server` 的 `typecheck` 含测试文件，`build` 用 `tsconfig.build.json` 排除 `*.test.ts`。
- 标识符用英文；注释用简体中文（专有名词、API 名称保持英文）；产品文案与文档/PRD 用中文。
- 生成物（`dist/`、各包 `lib/`、`.dsh/`、`.env`）不要提交。

## UI 视觉规范（Apple 风格，MUST）

Hola 与 Manager 共用同一套视觉语言：**安静、扁平、层级靠留白与描边，而不是靠阴影**。所有值必须来自各端
`src/common/styles/tokens.css`；组件 CSS 中禁止出现裸 `px` 字号、行高、圆角、色值与常驻阴影。

### 1. 字体与文字层级

| 角色        | 令牌         | 典型用途                          |
| ----------- | ------------ | --------------------------------- |
| 极细则/徽标 | `--fs-xs`    | 时间戳、计数、快捷键提示、角标    |
| 辅助说明    | `--fs-sm`    | 次要元信息、表格副标题            |
| 紧凑正文    | `--fs-md`    | 列表副行、轨迹元数据              |
| 正文        | `--fs-base`  | 表单、按钮、表格、说明文字        |
| 对话正文    | `--fs-chat`  | 用户/助手消息（仅 Hola）          |
| 弹层标题    | `--fs-title` | Dialog / Sheet / AlertDialog 标题 |
| 区块标题    | `--fs-lg`    | 卡片标题、大号按钮文字            |
| 二级标题    | `--fs-xl`    | 面板/分组标题                     |
| 页面主标题  | `--fs-2xl`   | 登录页、空状态主标题              |

- 行高只用 `--lh-none`(1) / `--lh-tight`(1.3) / `--lh-snug`(1.45) / `--lh-normal`(1.55) /
  `--lh-body`(1.62) / `--lh-loose`(1.72)。单行标题与图标用 `--lh-none`，正文用 `--lh-body`，长文用 `--lh-loose`。
- 字重语义固定：`400` 正文、`500` 控件与标签、`600` 标题与强调、`700` 仅品牌字标。禁止再用其它字重。
- 颜色只允许 `--c-fg`（主）/`--c-fg-2`（次）/`--c-fg-3`（弱），实底上的反白文字用 `--c-invert-fg`。
- 字号档位（小/标准/大）只通过 `data-*-font` 覆盖令牌实现，组件不得自行缩放。

### 2. 间距、尺寸与圆角

- 间距只用 `--sp-0/1/1-5/2/2-5/3/4/5/6/8/10/12/16`（2/4/6/8/10/12/16/20/24/32/40/48/64）。
  禁止 `3px`、`13px` 之类游离值；图标对齐的光学补偿写成 `calc(var(--icon-md) + 1px)` 并注释来源。
- 控件高度：`--ctrl-h-lg`（40px，大按钮）/`--ctrl-h`（36px，默认输入与按钮）/
  `--ctrl-h-sm`（32px，小按钮与小输入）/`--icon-btn`（32px，图标按钮）。同一行的控件必须同高。
- 圆角只用 `--r-xs`(4) / `--r-sm`(8) / `--r-md`(12) / `--r-lg`(16) / `--r-xl`(20) /
  `--r-panel`(28，对话框与 Composer) / `--r-full`（胶囊）。禁止 6px、10px 等非阶梯值。
- 边框统一 `1px solid var(--c-border)`；强调态用 `--c-border-strong`；选中下划线等结构性线条可用 `2px`；
  0.5px 仅用于 Retina 分隔线，不得用于浮层描边。

### 3. 阴影与层级

- **常驻阴影是禁止项**：`input`、`textarea`、`select`、`card`、静态按钮一律不加 `box-shadow`，只用描边；
  对比度不足时调整 `--c-border` / `--c-surface`，不要堆阴影。
- 阴影只允许出现在真正浮起的层：下拉/选择器弹层、Dialog/Sheet、Tooltip、Toast、浮动回底按钮，
  以及 Composer 聚焦态（`--shadow-composer-focus`）。开关滑块可用 `0 1px 2px rgba(0,0,0,.2)` 的物理投影。
- 层级：遮罩 `--z-overlay`、Toast `--z-toast`；组件禁止自造 `z-index` 数字。

### 4. 组件统一基线

- **按钮**：`--fs-base`、`font-weight: 500`、`--r-sm`；`default` 用 `--c-accent` 实底 + `--c-accent-fg` 文字，
  `outline` 用描边 + `--c-bg`，`ghost` 透明 + `--c-hover`，`link` 用 `--c-accent`。禁用态统一 `opacity: .5`。
  hover 只改背景/颜色，禁止放大、发光或加阴影；按下统一使用 `base.css` 的 `button-tap` 轻触回弹。
- **表单**：输入/文本域/选择器同一高度、`--r-sm`、`background: var(--c-bg)`、`1px var(--c-border)`；
  聚焦统一 `border-color: var(--c-accent)` + `0 0 0 3px var(--c-accent-soft)`；标签 `--fs-base/500`；
  错误文案 `--fs-base` + `--c-danger`，紧贴字段下方 `--sp-1`。
- **弹层**：标题 `--fs-title/600/--lh-none`，描述 `--fs-base` + `--c-fg-2`，面板 `--r-panel`/`--r-md` +
  `1px var(--c-border)` + `--shadow-lg`；操作区右对齐，主操作在右。
- **表格**：表头 `--fs-sm/600` + `--c-fg-2`，行高 `--row-h`，单元格 `--sp-3`，分隔线仅横向
  `1px var(--c-border)`，hover 用 `--c-hover`，禁止斑马纹与竖线。
- **标题/副标题**：主标题 `--fs-2xl/600`，副标题 `--fs-base` + `--c-fg-2`；层级差靠字号与颜色，不靠字重堆叠。
- **异常提示**：就地展示（字段下或区块内）用 `--c-danger` 文本；阻断式用 `Alert`（`--c-danger-soft` 底 +
  `--c-danger` 描边/文字）；禁止使用纯红大色块与感叹号图标墙。
- **开关**：关闭态 `--c-switch-off` 中性灰轨道，开启态 `--c-accent` 强调色轨道，滑块恒为 `--c-invert-fg`；
  生命周期内只动 `background-color` 与 `transform`。禁止出现“开=白底、关=灰底”的反向表达。

### 5. 验收口径

- 新增/修改 UI 必须逐项对照本规范自查：字号、行高、字重、色值、圆角、边框、间距、阴影是否全部走令牌。
- 组件 CSS 里出现裸 `font-size: <n>px`、`line-height: <小数>`、`border-radius: <n>px`、
  `box-shadow`（除上述白名单）即视为不合格。
- Manager 主题通过 Ant Design seed token 与 `--c-accent` 系列变量生效（不再使用 `data-manager-*`）；Hola 通过 `data-hola-*`。禁止跨端复用另一端的属性名。

## 代码注释与文件头规范（MUST）

### 文件头

所有手写源码文件（`.ts`、`.tsx`、`.mjs`、`.css`、`.sql`、`.rs`、`.html`）必须包含文件头，明确版权与作者；生成物（`dist/`、各包 `lib/`）和第三方代码除外。TypeScript / JavaScript / CSS / SQL 使用：

```ts
/**
 * @name {文件名|Class类名|方法名}
 * @description {关键描述}
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */
```

Rust 使用 `//`、HTML 使用 `<!-- ... -->`，保持同样的六项字段。

### 注释原则

1. **只解释“为什么（Why）”，不翻译“是什么（What）”**
   - 严禁为自明代码写废话注释（如 `// 循环遍历用户列表`、`i++ // i 加 1`）。
   - 注释仅用于说明：业务规则背景、设计取舍、非直观的边界条件、第三方接口的 Workaround 或算法意图。

2. **公开接口必须有结构化文档注释**
   - 所有对外暴露的类、函数、方法、复杂类型，必须使用对应语言的标准文档格式（JSDoc、Docstring、Go Doc、JavaDoc 等）。
   - 文档注释需简明包含：核心职责、关键参数约束（可为空、单位、范围）、返回值说明、可能抛出的异常或副作用（写库、修改外部状态）。

3. **复杂逻辑与魔数必须行内说明**
   - 正则表达式、位运算、复杂条件组合、魔法数字或反直觉写法，必须在上方用简短单行注释解释意图。

4. **保持克制与同步**
   - 优先通过清晰的变量/函数命名让代码自解释，能用命名解决的问题不写注释。
   - 修改现有代码时，必须同步更新或删除过时注释；严禁保留被注释掉的废弃代码块。

5. **规范使用标准标签**
   - 未完成逻辑或已知临时方案统一使用大写前缀：`TODO:`（待办）、`FIXME:`（待修复）、`HACK:`（临时兼容处理，需说明原因）。

6. **语言与格式**
   - 注释语言使用简体中文（专有名词、API 名称保持英文），语句简练、客观，不带口语废话。
   - 每个新增的公开函数/组件/类型必须有 JSDoc；新增的非直观逻辑必须有 Why 注释。

## 文档地图（与代码有出入时以代码为准）

- `docs/architecture.md`：多租户边界、Harness 结论、数据表。注意其中 `packages/contracts` 等仍是规划。
- `docs/api.md`：认证、`/sessions`、`/hosts/ensure`、Host 只读接口、错误码。
- `docs/adr/0001-harness-integration.md`：不 fork 上游的理由与版本锁定策略。
- `docs/prd/v0.0.1_项目初始化.md`：产品范围、域名、生产 Node 26。
- `docs/prd/v0.0.2_标准化规范.md`：目录、文件命名、基础设施（`infra/` 资源、`deploy/` 发布）、数据、测试、脚本、CI 的强制规范；
  新增目录或文件类型前先改这份。
- `docs/prd/v0.1.0_管理端主题与布局.md`：管理端三维主题（明暗/字号/密度）与 Apple 风格外壳的需求、验收标准与排期。
- `docs/prd/v0.2.0_Hola_OpenBot产品需求.md`：**已废止**；仅保留 CRUD 范围与验收口径作为历史参考。
- `docs/prd/v0.2.0_OpenBot测试计划.md`：OpenBot API/UI 分层用例、风险与执行状态。
- `docs/prd/v0.3.0_Hola_AI会话二开需求.md`：Hola 自有 AI 会话（SDK 桥接、消息/审批/附件、资产生效）的需求与验收标准。
- `docs/prd/v0.4.0_Hola优化交互体验.md`：三栏首页、会话平铺/项目管理、批量软删除、设置（主题/密度/供应商/扩展）的现行需求。
- `docs/prd/v0.6.0_Hola现代化AI平台重设计.md`：对齐 Gemini / ChatGPT / DeepSeek 的现代化工作台重设计需求、Token、验收与排期。
- `docs/prd/v0.21.2_Hola与DSH体验对齐.md`：5175 与 DSH 官方 Web 的实测对比、模型 readiness/错误中文化修复与后续迭代优先级。
- `docs/prd/v0.22.0_Hola体验对齐迭代2.md`：输入卡 chips、会话头/侧栏收敛、消息用时、真实设置预览与 Playwright UI 门禁。
- `docs/adr/0002-openbot-client-architecture.md`：DSH 扩展面调研、混合架构（官方对话 + 自研资产壳）与端侧策略。
- `docs/adr/0003-openbot-ux-ia.md`：OpenBot 信息架构、交互与苹果风视觉规范。
- `docs/adr/0004-shadcn-tailwind.md`：v0.5.0 前端框架迁移（shadcn/ui + Tailwind CSS，废弃 antd）的决策与主题映射。
- `infra/nginx/README.md`：Hola 生产/测试/本地域名、`/colax-api` 同源代理与证书前置条件。
- `apps/hola/harness-plugins/session-persistence-mysql/README.md`：MySQL 持久化契约、租约、批量提交、测试前置。
- `apps/hola/harness-plugins/session-persistence-sqlite/README.md`：SQLite 持久化契约与桌面本地模式接入。
- `apps/hola/desktop-runtime/README.md`：桌面运行时依赖包与 profile 模板。
- `docs/database/README.md`：数据库表清单、ER 图、模块/路由对应、事件模型、存储驱动差异与线上 D1 快照（逐表详见 `03-tables.md`、`04-dsh-tables.md`、`05-module-mapping.md`）。
- `docs/database/00-naming-standard.md`：数据表命名规范（Scope 前缀、公共/产品归属、存量表改名矩阵与分阶段治理）。
- `deploy/github-releases.md`：Hola 桌面端 GitHub Actions 构建与 GitHub Releases 发布/下载说明。
- `docs/prd/v0.62.0_Hola桌面双存储与官网.md`：桌面云/本地双存储、云端认证与官网需求。
- `docs/prd/v0.63.0_Hola桌面端GitHub发布与官网下载.md`：官网 GitHub/下载入口与 GitHub Actions 桌面发布流水线需求。
- `docs/prd/v0.63.4_修复Release发布与安装包收集.md`：修复 Ubuntu runner AppImage 打包失败并 bump `0.63.4`。
- `docs/prd/v0.64.0_Manager全页面排版与图标体系.md`：全页面层次与主次操作重构、菜单/按钮全量图标、字号切换与防换行对齐，并 bump `0.64.0`。
- `docs/prd/v0.66.0_Manager设计工程与交互质感改造.md`：Emil Kowalski 设计工程技能落地 Manager，动效令牌/按压反馈/材质降级/reduced-motion 与移动端安全区，并 bump `0.66.0`。
- `docs/prd/v0.66.1_修复Manager菜单字号与弹层视觉.md`：修复侧栏二/三级菜单字号并统一全部 Modal/Drawer 弹层视觉，并 bump `0.66.1`。
- `docs/prd/v0.66.2_修复Manager列表页一屏式表格布局.md`：列表页固定搜索/表头/分页、仅表格正文滚动的一屏式布局，并 bump `0.66.2`。
- `docs/prd/v0.66.3_修复Manager移动端会话日志筛选与顶部Tab适配.md`：移动端筛选控件等宽等高、顶部 Tab 去滚动条与分栏均分，并 bump `0.66.3`。
- `docs/prd/v0.66.4_修复Manager移动端结果区与工具栏分页规范化.md`：移动端筛选两列网格、紧凑标题区与规范分页，PC 工具栏单行等高对齐，并 bump `0.66.4`。
- `docs/prd/v0.66.5_修复Hola新会话无法切换模型.md`：新建会话草稿态支持切换模型并在首次创建会话时持久化，并 bump `0.66.5`。
- `docs/prd/v0.66.6_修复Manager可读性与移动端操作列.md`：阶段 1——对比度/字号、标题语义、路由标题、skip link、控件可访问名称与移动端固定 36px 操作列，并 bump `0.66.6`。
- `docs/prd/v0.66.7_修复Manager设计系统与弹层主题一致性.md`：阶段 2——间距/字号令牌治理、Antd 弹层令牌映射、统一 Modal footer、主题预览/对比度警示/重置确认与字号联动，并 bump `0.66.7`。
- `docs/prd/v0.66.8_修复Manager交互反馈与移动端信息密度.md`：阶段 3——移动端折叠筛选与计数、Popconfirm/行级 pending、字段级校验、空态/重试/Skeleton/等宽数字，并 bump `0.66.8`。
- `docs/prd/v0.66.9_修复Manager首页布局与内边距.md`：修复首页分区标题字号、卡片内边距与 960px 居中布局，并 bump `0.66.9`。
- `docs/prd/v0.66.10_修复Manager全端视觉与多屏适配.md`：关闭表头竖线、列表与看板平板/手机紧凑适配、移动端设置底部抽屉与全端截图审计，并 bump `0.66.10`。
- `docs/prd/v0.66.11_修复Manager权限页签重复与页面视觉优化.md`：收紧 pageHead、移除权限页重复 Tabs、修正新建角色复选框对齐、优化会话详情/首页/主题设置排版，并 bump `0.66.11`。
- `docs/prd/v0.67.0_Hola云端与桌面Skills_MCP安装管理.md`：云端与桌面 Skills / MCP 安装、同步、运行时生效与状态可见需求。
  v0.67.0 起 `hola_skills` / `hola_mcp_servers` 增加 manifest、密钥密文、状态、版本与能力字段；`/openbot/assets/*`
  新增 capabilities、skills/mcp-servers 的 import/probe/retry/sync 接口；桌面本地将启用的 Skill 物化到
  `<DSH_HOME>/skills/`，MCP 生成 `<DSH_HOME>/assets.mcp.patch.yml` 并通过可重复 `--patch` 与进程环境变量注入密钥，
  MCP 变更时空闲 SDK 运行时立即重建、忙碌运行时在回合结束后下一条消息前重建；扩展管理页支持粘贴/URL 导入、
  状态徽标、轮询、探测/重试/同步与真实 Plugin 安装链路。云端 `edge-chat` 注入启用 Skills 目录并提供 `skill`
  工具与 `/技能名` 展开，按资产版本缓存 Streamable HTTP MCP 工具目录，支持 OpenAI 兼容 / Anthropic 工具调用循环、
  工具事件落库（`chat/tool-call` / `chat/tool-result`）、`needs_auth` 状态回写与 SSRF 私网拦截。
  v0.68.0 起扩展管理新增「市场」页签，接入 skills.sh 搜索/一键导入与 Official MCP Registry 搜索/manifest 转换，
  相关环境变量 `ASSET_MARKET_*` 见 `.env.example`。

- `docs/prd/v0.68.0_Hola_Skills与MCP市场.md`：接入 skills.sh 与 Official MCP Registry 搜索及一键导入，扩展管理新增市场页签。
  v0.68.0 起 `/openbot/assets/market/skills/search|import` 代理 skills.sh 公开搜索并通过 GitHub 目录树读取技能文件走统一导入管线；
  `/openbot/assets/market/mcp/search` 代理 Official MCP Registry，转换 Streamable HTTP / npm stdio manifest 与配置提示，
  前端市场页签支持一键导入与预填确认；上游请求限制大小/超时并带 30 秒缓存。
- `docs/prd/v0.68.2_合入Manager视觉与权限优化.md`：将 v0.66.5–v0.66.11 的 Manager 修复与主干 v0.68.1 合并，统一版本 0.68.2。
- `docs/prd/v0.68.2_修复Hola空闲超时误杀上下文压缩.md`：聊天空闲看门狗将 DSH 运行时通知（含不产生前端帧的
  `compaction/*`、`step/start`、`llm/retry`）计入活动，避免长上下文压缩被误判为 `CHAT_TIMEOUT`，并 bump `0.68.2`。
- `docs/prd/v0.68.3_修复Hola_Online_macOS已损坏.md`：macOS 平台配置启用 ad-hoc `signingIdentity: "-"` 为整个
  `.app` 签名，工作流增加 `codesign --verify --deep --strict` 校验，修复下载 DMG 打开提示“已损坏”，并 bump `0.68.3`。
- `docs/prd/v0.69.0_Hola官网首页重设计.md`：官网首页改为真实场景驱动的工作台视觉，含首屏动画、场景切换、双存储流向图与三端响应式，并 bump `0.69.0`。
- `docs/prd/v0.70.0_Hola桌面运行时瘦身.md`：P0～P3 精简桌面本地运行时（开发产物/跨平台/未用上游包/Server 去重/Node 瘦身）并补齐流式桥部署，并 bump `0.70.0`。
- `docs/prd/v0.71.0_Hola入口收敛与Codex风格优化.md`：入口唯一性归属、长标题 hover 遮挡修复与 Codex 设计令牌落地，并 bump `0.71.0`。
- `docs/prd/v0.72.0_第三方登录邮箱校验与用户中心.md`：Google/GitHub 登录注册、邮箱校验门与 ucenter 个人中心站，并 bump `0.72.0`。
- `docs/prd/v0.72.1_修复注册邮箱验证码流程.md`：注册页发码与最新验证码校验闭环、移除注册页第三方入口，并 bump `0.72.1`。
- `docs/prd/v0.72.2_修复注册页视觉与邮件投递.md`：注册卡片高度与移动端溢出修复、实时置灰与 SMTP 投递，并 bump `0.72.2`。
- `docs/prd/v0.72.3_修复注册Tab等分布局.md`：注册 Tab 等分布局修复与外部服务配置清单，并 bump `0.72.3`。
- `docs/prd/v0.72.4_修复OAuth认领未验证账号与GoogleClientID.md`：OAuth 认领未验证账号与 Google Client ID 前缀修复，并 bump `0.72.4`。
- `docs/prd/v0.72.5_修复OAuth经代理访问与网络异常处理.md`：Node fetch 遵循代理与 OAuth 网络异常处理，并 bump `0.72.5`。
- `docs/prd/v0.72.6_登录target跳转与关闭邮箱注册.md`：登录 target 落地、退出回跳、个人中心入口与关闭邮箱注册，并 bump `0.72.6`。
- `docs/prd/v0.72.7_修复注册Tab文案.md`：注册 Tab 文案明确提示暂未开放，并 bump `0.72.7`。
- `docs/prd/v0.72.8_修复ucenter深链接404与生产OAuth回调说明.md`：ucenter SPA 回退与 GitHub 生产回调说明，并 bump `0.72.8`。
- `docs/prd/v0.73.1_修复D1迁移空语句.md`：D1 增量迁移空语句修复与回归单测，并 bump `0.73.1`。
- `docs/prd/v0.73.2_修复Hola桌面端OAuth跳转个人中心.md`：OAuth 按 `app` 回落地 Hola/ucenter、桌面 WebView 回调改道、
  生产在线版与桌面 Release 自动验证，并强化缺陷/增量/存量/Online/桌面自动化测试规范，bump `0.73.2`。
- `docs/prd/v0.73.3_修复生产验证资产命名与Bot拦截.md`：修正统一版 Release 资产期望命名为 `Hola_`、
  关闭生产 Zone 的 Bot Fight Mode 修复 GitHub runner 403，并补充字面量与收集一致性回归测试，bump `0.73.3`。
- `docs/prd/产品架构总设计.md`：Hola 个人 AI 伙伴、官方验证 Hub、三端与 TOB 总架构。
- `docs/prd/P0_P1落地规划.md`：依总架构制定的 P0/P1 分阶段任务、依赖与验收口径。
- `docs/prd/v0.73.0_Hub管理平台.md`：Hub 平台需求、数据模型、API 契约与验收标准。
- `docs/prd/v0.69.1_修复Hola快捷键无法使用.md`：通过物理按键 `code` 匹配与录制快捷键，修复 macOS Option 组合失配及输入框聚焦拦截，并 bump `0.69.1`。
- `docs/prd/v0.69.2_修复Hola云端工作目录与注册失败.md`：云端每用户个人目录与工作目录、注册/登录 503 修复（PBKDF2 + Argon2id 兼容重哈希）、错误文案按错误码映射，并 bump `0.69.2`。

## 不要做

- 不要新增对 `@colax/hola` / `@colax/contracts` 的引用或脚本——它们还不存在（`@colax/manager` 已存在）。
- 不要把产品端 `colax.auth.v1` Cookie 当成 Manager 登录态；Manager 用 JWT Bearer + 自己的 localStorage。
- 不要把 `owner_id` / `userId` 从请求体传进 `/sessions` 或 `/hosts/ensure`。
- 不要恢复 `localStorage` 登录态兜底，也不要移除 `hop.ts` 的熔断。
- 不要在用户 Host 上渲染登录表单或注册入口。
- 不要给 `settings.launcher` 再声明子槽。
- 不要用 `pnpm update` 跨版本升级 `@deepseek-ai/*`。
- 不要假设 `hola_ai_providers`、Skills、MCP、Agent 已有接口（审计日志 `/manager/audit-logs` 已有）。
