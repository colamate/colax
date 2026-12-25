# WebCli_PRO API 文档

> 本文档基于 WebCli_PRO 当前源码整理，覆盖 CLI 全部命令与选项、通用 `browser` 全部动作、3 个内置站点适配器、本地 daemon HTTP/WS 协议、Chrome 扩展桥接协议、会话生命周期、输出格式与错误码。
>
> 版本以源码为准：CLI / daemon `VERSION = 1.0.0`（`src/config.js`），扩展 `manifest.json` 版本 `1.0.20`。文档更新日期：2026-12-25。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [cli.md](./cli.md) | CLI 语法与参数解析、全局选项、全局命令（`help` / `version` / `list` / `doctor` / `daemon` / `consent` / `rate-limit`）、退出码、输出格式、环境变量、用户适配器开发契约 |
| [browser.md](./browser.md) | 通用网页操控 `wpro browser`：会话规则、元素定位语法、全部 action 的参数/行为/返回结构、表单 CRUD、内容提取、截图、标签页、网络抓包、CDP |
| [adapters.md](./adapters.md) | 站点适配器命令：`baidu`（hot / search）、`qqdocs`（status / open / list / read / create / append / search）、`xiaohongshu`（search / note） |
| [daemon-protocol.md](./daemon-protocol.md) | daemon HTTP 接口、WebSocket `/ext` 协议、扩展 action 协议、CDP 白名单、会话租约与生命周期、多 Profile 路由、重试与超时 |
| [errors.md](./errors.md) | 错误类型、错误码表、退出码、JSON 错误结构、常见故障排查 |

## 架构总览

```
┌──────────────┐  HTTP 127.0.0.1:19825   ┌───────────────┐  WS /ext   ┌──────────────────┐  CDP  ┌────────────┐
│ wpro CLI     │ ──────────────────────▶ │ bridge daemon │ ─────────▶ │ Chrome 扩展 (MV3)│ ────▶ │ Chrome     │
│ 适配器/通用  │ ◀────────────────────── │ src/daemon.js │ ◀───────── │ extension/       │ ◀──── │ 真实浏览器 │
└──────────────┘   POST /command        └───────────────┘  结果消息   └──────────────────┘       └────────────┘
```

- **零第三方依赖**：仅使用 Node.js 内置模块（要求 Node.js >= 20），WebSocket 服务端为自实现的 RFC6455 轻量实现（`src/ws-server.js`）。
- **CLI 不直接连接 Chrome**：所有浏览器操作封装为命令对象，经本地 daemon 转发给 Chrome 扩展；扩展通过 `chrome.debugger`（CDP）在会话租约标签页中执行。
- **协议兼容 WebCLI**：默认端口 `19825`，请求头 `X-OpenCLI: 1`，命令对象格式 `{ id, action, session, surface, ... }`。
- **数据隔离**：用户数据目录默认 `~/.webcli-pro`，可通过 `WEBCLI_PRO_HOME` 覆盖。

## 快速开始

```bash
# 1) 诊断 daemon、扩展与适配器状态
node bin/wpro.js doctor

# 2) 查看所有适配器命令
node bin/wpro.js list --json

# 3) 通用网页操控
node bin/wpro.js browser open https://example.com
node bin/wpro.js browser state
node bin/wpro.js browser forms
node bin/wpro.js browser extract --full

# 4) 站点适配器
node bin/wpro.js baidu search "WebCli_PRO" --limit 5 --json
node bin/wpro.js qqdocs list recent --limit 20 --json
node bin/wpro.js xiaohongshu search "咖啡" --limit 10 --json
```

> 项目未执行 `npm link` 时，使用 `node bin/wpro.js ...` 调用；安装为全局命令后等价于 `wpro ...`。下文统一简写为 `wpro`。

### 扩展加载

1. 打开 `chrome://extensions`，开启「开发者模式」。
2. 点击「加载已解压的扩展程序」，选择 **包含 `manifest.json` 的目录**：`WebCli_PRO/extension`（不是项目根目录）。
3. 修改扩展代码或图标后，在扩展管理页点击「重新加载」。

## 目录结构（与开发相关）

```
WebCli_PRO/
├── bin/wpro.js                 CLI 入口：调用 runCli，统一错误输出与退出码
├── src/
│   ├── config.js               版本、端口、用户目录、runtime 全局选项
│   ├── errors.js               CliError 家族与浏览器错误分类
│   ├── registry.js             cli() 命令注册契约、buildKwargs、Strategy
│   ├── discovery.js            内置适配器与用户适配器加载
│   ├── router.js               CLI 参数解析、全局命令、适配器分发、输出渲染
│   ├── page.js                 Page 高层 API（导航/交互/提取/扩展能力）
│   ├── scripts.js              注入页面的自包含脚本（定位/表单/提取/等待/stealth）
│   ├── bridge.js               CLI → daemon 的 HTTP 请求、重试与错误映射
│   ├── daemon.js               本地 HTTP + WS bridge daemon
│   ├── ws-server.js            零依赖 RFC6455 WebSocket 服务端
│   ├── commands/browser.js     browser 动作路由、参数与输出
│   ├── consent.js              敏感站点风险确认
│   ├── rate-limit.js           适配器限速检查与记录
│   └── format.js               颜色、JSON、表格、KV、错误渲染
├── adapters/
│   ├── baidu/{search,hot}.js
│   ├── qqdocs/{_shared,status,open,list,read,create,append,search}.js
│   └── xiaohongshu/{search,note}.js
├── extension/                  Chrome MV3 扩展（加载此目录）
│   ├── manifest.json
│   ├── dist/background.js      扩展端 WS 连接、会话租约、CDP 动作
│   ├── popup.html / popup.js   扩展弹窗（连接状态、Profile contextId）
│   └── icons/                  图标与 icon-ai.svg 源文件
└── docs/                       本文档目录
```

## 用户数据目录

默认 `~/.webcli-pro/`（`WEBCLI_PRO_HOME` 可覆盖）：

| 文件 | 用途 |
| --- | --- |
| `daemon.log` | daemon 启动后的 stdout/stderr 日志（由 `ensureDaemon` 追加写入） |
| `daemon.pid` | 运行中 daemon 的 PID |
| `config.json` | CLI 配置，如 `boundSession` / `boundAt` / `contextId` |
| `consent.json` | 站点风险确认记录：`{ "<site>": { agreedAt } }` |
| `rate-limit-config.json` | 限速覆盖配置：`{ "<site>": { minIntervalMs, dailyLimit } }` |
| `rate-limit-state.json` | 限速状态：`{ "<site>": { date, count, lastAt } }` |
| `qqdocs-last.json` | 最近一次 `qqdocs open/read/create/append` 的文档信息 |
| `clis/*.js` | 用户自定义适配器（`_` 或 `.` 开头的文件/目录会被跳过） |

## 环境变量

| 变量 | 作用 | 默认值 |
| --- | --- | --- |
| `WEBCLI_PRO_HOME` | 用户数据目录 | `~/.webcli-pro` |
| `WPRO_DAEMON_PORT` | daemon 监听端口（优先级最高） | `19825` |
| `OPENCLI_DAEMON_PORT` | daemon 端口（兼容变量，`WPRO_DAEMON_PORT` 未设时生效） | `19825` |
| `WPRO_CONTEXT_ID` | 默认浏览器 Profile 的 `contextId`（等价 `--context`） | 无 |
| `WPRO_WINDOW` | 默认窗口模式 `foreground` / `background`（等价 `--window`） | 浏览器前台 / 适配器后台 |
| `WPRO_YES` | `1` 或 `true` 时等价 `--yes`（自动确认风险声明） | 关闭 |
| `WPRO_DEBUG` | `1` 时输出错误堆栈与适配器加载失败详情 | 关闭 |
| `WPRO_NO_CACHE` | `1` 时对适配器模块 URL 追加时间戳，跳过 ESM 缓存 | 关闭 |
| `NO_COLOR` | 非空时关闭颜色（当非 TTY 时也自动关闭） | 自动判断 |
| `WPRO_DAEMON_VERBOSE` | `1` 时 daemon 日志同步输出到 stderr | 关闭 |

## 重要约定

- **端口**：daemon 固定监听 `127.0.0.1:19825`；扩展端 `extension/dist/background.js` 硬编码连接 `localhost:19825`（未读取端口环境变量），因此自定义端口时需同步修改扩展或重新构建。
- **CLI 超时**：daemon `/command` 默认超时 120 秒（请求体 `timeout` 单位为**秒**）；CLI 端 `--timeout <ms>` 目前仅作用于 `browser wait`，其余命令使用默认请求超时。
- **URL 安全**：`page.goto` 与扩展 `navigate` 仅允许 `http://` / `https://`；`tabs new` 同样限制。
- **错误处理**：CLI 任何异常最终由 `bin/wpro.js` 统一格式化；`--json` 时错误 JSON 输出到 **stdout**，普通模式输出到 stderr。详见 [errors.md](./errors.md)。

## 相关文档

项目根目录另有：

- `README.md`：项目简介与设计说明。
- `skills/webcli-pro/SKILL.md`：供 AI Agent 使用的精简操作指南。
