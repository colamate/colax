# Daemon、扩展桥接与 CDP 协议

实现文件：`src/daemon.js`（HTTP + WS 服务端）、`src/ws-server.js`（零依赖 RFC6455）、`src/bridge.js`（CLI 侧客户端）、`src/page.js`（命令封装）、`extension/dist/background.js`（扩展端接收与执行）。

```text
CLI (wpro) ──HTTP POST /command──▶ daemon(127.0.0.1:19825) ──WS /ext──▶ Chrome 扩展 ──CDP──▶ Chrome
CLI (wpro) ◀──HTTP response─────── daemon ◀──WS result──────── Chrome 扩展 ◀──CDP 结果──── Chrome
```

---

## 1. 进程与端口

| 项 | 值 | 来源 |
| --- | --- | --- |
| 监听地址 | `127.0.0.1`（仅回环） | `src/daemon.js` |
| 端口 | `WPRO_DAEMON_PORT` → `OPENCLI_DAEMON_PORT` → `19825` | `src/config.js` |
| daemon 版本 | `VERSION = '1.0.0'` | `src/config.js`（`/status.daemonVersion`） |
| 扩展版本 | `manifest.json` 的 `version`（当前 `1.0.20`） | `extension/manifest.json` |
| 兼容范围 | 扩展在 `hello` 中上报 `compatRange: ">=0.0.1"` | `extension/dist/background.js` |
| 日志文件 | `~/.webcli-pro/daemon.log`（`ensureDaemon` 追加写入） | `src/config.js` |
| PID 文件 | `~/.webcli-pro/daemon.pid` | `src/config.js` |

> ⚠️ 扩展端 `extension/dist/background.js` 顶部将 `DAEMON_PORT = 19825`、`DAEMON_HOST = "localhost"`、`DAEMON_PING_URL = http://localhost:19825/ping`、`DAEMON_WS_URL = ws://localhost:19825/ext` **硬编码**。CLI/daemon 改端口（`WPRO_DAEMON_PORT`）后，扩展不会跟随，需同步修改扩展构建产物并重新加载扩展。

**daemon 自动拉起（`ensureDaemon`）**

1. `GET /ping`（超时 1s）成功则直接复用。
2. 否则 `spawn(process.execPath, [src/daemon.js], { detached: true, stdio: ['ignore', logFd, logFd] })`，带 `WPRO_DAEMON_PORT`。
3. 每 80ms 轮询 `/ping`（超时 400ms），最长 4000ms；失败抛 `BrowserCommandError`，code `DAEMON_START_FAILED`，提示查看日志路径。

**关闭**：`wpro daemon stop` 调用 `POST /shutdown`；daemon 也监听 `SIGTERM` / `SIGINT`，关闭时拒绝所有 pending 命令（`daemon_shutdown`）、关闭扩展 WS、关闭 HTTP 服务、删除 PID 文件并以 0 退出。

---

## 2. HTTP 接口

### 2.1 通用安全规则

所有 HTTP 请求进入 `handleHttp`：

1. **Origin 校验**：若请求带 `Origin` 头且不以 `chrome-extension://` 开头 → `403 { ok:false, error:'Forbidden: cross-origin request blocked' }`（普通网页跨域请求与预检都会被拒）。
2. `OPTIONS`（通过 Origin 校验后）→ `204` 空响应。
3. **`X-OpenCLI` 头**：除 `GET /ping` 外所有接口必须带非空 `x-opencli` 头（CLI 固定发送 `X-OpenCLI: 1`），否则 `403 { ok:false, error:'Forbidden: missing X-OpenCLI header' }`（防浏览器简单请求 CSRF）。
4. **请求体上限**：`POST /command` 读取 body 超过 **8MB** → `413 { ok:false, error:'Invalid JSON body: Request body too large' }`（`readBody` 抛 `statusCode: 413`，被 JSON 解析 catch 使用）。
5. 其它异常 → `500 { ok:false, error }`；未知路径 → `404 { ok:false, error:'Not found' }`。
6. 响应统一 `Content-Type: application/json; charset=utf-8`。

### 2.2 路由一览

| 方法 | 路径 | X-OpenCLI | 说明 |
| --- | --- | --- | --- |
| `GET` | `/ping` | 否 | 扩展探活 / CLI 判断 daemon 是否在线。`200 { ok:true, product:'webcli-pro' }`；若带 `chrome-extension://` Origin 会回显 `Access-Control-Allow-Origin` |
| `OPTIONS` | 任意 | 否 | `204` 空响应 |
| `GET` | `/status` | 是 | daemon 与扩展连接状态；可选 `?contextId=<id>` 按 Profile 查询 |
| `GET` | `/logs` | 是 | 读取日志（最多 300 条）；可选 `?level=info|warn|error` |
| `DELETE` | `/logs` | 是 | 清空日志缓冲区，`200 { ok:true }` |
| `POST` | `/shutdown` | 是 | `200 { ok:true, message:'Shutting down' }`，约 60ms 后执行关闭 |
| `POST` | `/command` | 是 | 向扩展下发命令并等待结果 |
| 其它 | — | — | `404` |

### 2.3 `GET /status`

```json
{
  "ok": true,
  "product": "webcli-pro",
  "pid": 71132,
  "uptime": 123.45,
  "daemonVersion": "1.0.0",
  "extensionConnected": true,
  "extensionVersion": "1.0.20",
  "extensionCompatRange": ">=0.0.1",
  "contextId": "9y87h64g",
  "profileRequired": false,
  "profileDisconnected": false,
  "profiles": [
    {
      "contextId": "9y87h64g",
      "extensionConnected": true,
      "extensionVersion": "1.0.20",
      "extensionCompatRange": ">=0.0.1",
      "pending": 0,
      "lastSeenAt": 1790000000000
    }
  ],
  "pending": 0,
  "commandResultUnknown": 0,
  "memoryMB": 48.2,
  "port": 19825
}
```

字段语义：

| 字段 | 说明 |
| --- | --- |
| `extensionConnected` | 本次路由（`?contextId=` 或自动）是否解析到在线扩展；无扩展或指定 Profile 未连接时为 `false` |
| `extensionVersion` / `extensionCompatRange` | 来自扩展 `hello` 消息，未上报时省略 |
| `contextId` | 命中的 Profile；未命中时为请求指定的 `contextId`（若有）或省略 |
| `profileRequired` | 多个 Profile 在线且未指定 `contextId` 时为 `true` |
| `profileDisconnected` | 显式指定了 `contextId` 但该 Profile 未连接时为 `true` |
| `profiles` | 所有当前未关闭的扩展连接（`ws.closed === false`） |
| `pending` | 当前未完成命令总数（`pending.size`） |
| `commandResultUnknown` | 累计「命令已下发但扩展在返回结果前断连」的次数（进程生命周期内累加，不重置） |
| `memoryMB` | `process.memoryUsage().rss` 四舍五入到 0.1MB |
| `uptime` | 自 daemon 启动的秒数（浮点） |

> `/status` 无论是否连通扩展都返回 `200`。

**Profile 路由 `resolveRoute(contextId)`**（`/status`、`/command` 共用）：

| 条件 | 结果 | `/command` HTTP 状态 |
| --- | --- | --- |
| 指定 `contextId` 且该 Profile 在线 | 路由到该连接 | 正常处理 |
| 指定 `contextId` 但未连接 | `errorCode: 'profile_disconnected'`，`error: Browser profile "<id>" is not connected`，hint 提示确认对应 Profile 的扩展已启用 | `503` |
| 未指定，且 0 个 Profile 在线 | `errorCode: 'extension_disconnected'`，hint 提示在 `chrome://extensions` 加载 `WebCli_PRO/extension` 或运行 `wpro doctor` | `503` |
| 未指定，且恰好 1 个 Profile 在线 | 路由到该 Profile | 正常处理 |
| 未指定，且 ≥2 个 Profile 在线 | `errorCode: 'profile_required'`，`error: Multiple browser profiles connected (...); specify --context <id>` | `409` |

### 2.4 `POST /command`

**请求体（JSON）**

| 字段 | 必填 | 类型 | 说明 |
| --- | --- | --- | --- |
| `id` | 是 | string | 命令唯一 ID；同一 `id` 在 pending 期间重复提交会 `409`。CLI 生成格式：`wpro_<pid>_<ms>_<自增计数>` |
| `action` | 否 | string | 扩展动作名（见 §5），缺省记录为 `unknown`，扩展会返回 `Unknown action: undefined` |
| `session` | 视 action | string | 会话名（扩展 `getSessionName` 对空值抛 `session_required`） |
| `surface` | 否 | `browser` \| `adapter` | 决定租约角色 / 标签组（默认 `browser`） |
| `siteSession` | 否 | `persistent` \| `ephemeral` | 仅 `surface=adapter` 生效，覆盖租约生命周期 |
| `windowMode` | 否 | `foreground` \| `background` | 覆盖会话窗口模式 |
| `idleTimeout` | 否 | number（秒） | `>0` 时覆盖该会话空闲超时（扩展内部 `*1000` 为毫秒） |
| `contextId` | 否 | string | 目标 Chrome Profile ID；缺省走自动路由 |
| `timeout` | 否 | number（秒） | daemon 侧等待扩展结果超时；`>0` 有效，默认 **120** 秒 |
| `page` | 否 | string | CDP targetId（来自上次响应的 `page`），用于定位多标签页会话中的目标页 |
| `…` | — | any | 动作专属字段（`code`、`url`、`op`、`domain`、`files`、`text`、`cdpMethod`…），daemon 原样通过 WebSocket 转发 |

**daemon 处理流程与错误**

1. JSON 解析失败（或 body 超 8MB）→ `400` / `413`，`{ ok:false, error:'Invalid JSON body: ...' }`。
2. 缺少 `id` → `400 { ok:false, error:'Missing command id' }`。
3. `resolveRoute(body.contextId)` 失败 → `409`（`profile_required`）或 `503`（`extension_disconnected` / `profile_disconnected`），body 为 `{ id, ok:false, errorCode, error, errorHint }`。
4. 同一 `id` 已在 pending → `409 { id, ok:false, error:'Duplicate command id already pending; retry' }`。
5. 注册 pending，向扩展 WS 发送 `JSON.stringify(body)`（包含 `timeout` 字段；扩展忽略未知字段）。
6. 成功拿到扩展结果 → 原样 `200` 返回扩展消息，例如：
   - 成功：`{ id, ok:true, data, page? }`
   - 业务失败：`{ id, ok:false, error, errorCode?, errorHint? }`（**HTTP 仍是 200**）
7. 超时（`timeout*1000` ms）→ 移除 pending，`408 { ok:false, error:'Command timeout (120s)', errorCode:'command_timeout' }`。
8. WS 发送同步抛错或其它失败 → `502 { ok:false, error }`（可能带 `errorCode`，如扩展断连时 pending reject 的 `extension_disconnected` / `command_result_unknown` / `daemon_shutdown`）。
9. 扩展断连时对 pending 的处理（`unregisterExtensionConnection`）：
   - `dispatched === true` → `errorCode: 'command_result_unknown'`，`commandResultUnknown++`；
   - `dispatched === false` → `errorCode: 'extension_disconnected'`。

> 说明：命令结果以扩展 `ok` 字段为准，HTTP 200 不代表业务成功。CLI 侧 `bridge.js` 会检查 `result.ok === false` 并抛出 `BrowserCommandError(result.error, result.errorCode, result.errorHint)`。

**请求示例**

```bash
curl -s -X POST http://127.0.0.1:19825/command \
  -H 'X-OpenCLI: 1' -H 'Content-Type: application/json' \
  -d '{"id":"demo_1","action":"exec","session":"default","surface":"browser","code":"document.title","timeout":30}'
```

```json
{ "id": "demo_1", "ok": true, "data": "Example Domain", "page": "ABC123TARGETID" }
```

### 2.5 `GET /logs` / `DELETE /logs`

- 内存环形缓冲最多 **300** 条（超出丢最旧）；每条 `{ level: 'info'|'warn'|'error', msg: string, ts: number }`。
- 来源：daemon 自身生命周期日志（socket 连接/Profile 连接/替换/断开/心跳丢失/服务错误）及扩展通过 WS `type:'log'` 转发的 `[ext] ...` 日志。`level` 非 `error`/`warn` 一律记为 `info`。
- `?level=warn` 精确过滤；`DELETE /logs` 清空数组。
- `WPRO_DAEMON_VERBOSE=1` 时 daemon 同时把日志写到 stderr（daemon.log）。

---

## 3. CLI ↔ daemon 客户端行为（`src/bridge.js`）

### 3.1 `sendCommand` / `sendCommandFull`

```js
sendCommand(action, params = {}, { retries = 4, timeoutSec } = {})      // 返回 result.data
sendCommandFull(action, params = {}, { retries = 4, timeoutSec } = {})  // 返回 { data, page }
```

- **ID**：每次尝试生成新的 `wpro_<pid>_<Date.now()>_<counter>`。
- **contextId 解析 `resolveContextId()`**（当 `params.contextId` 未传时）：
  1. `runtime.contextId`（`--context` 或 `WPRO_CONTEXT_ID`）；
  2. `~/.webcli-pro/config.json` 的 `contextId`（`wpro context <id>` 持久化）；
  3. `GET /status` 返回的 `contextId`；
  4. `/status.profiles` 恰好 1 个时取该 Profile。
  - 结果非空则合并进命令体 `contextId`。
- **超时**：`secs = timeoutSec ?? 120`；`timeout` 字段为 `command.timeout ?? secs`；HTTP 客户端 Abort 超时 = `max(secs*1000 + 5000, 15000)` ms。
- **响应处理**：
  - 响应不是合法 JSON → `BrowserCommandError`，code `BAD_DAEMON_RESPONSE`（`daemon 返回了非法响应（HTTP <status>）`）。
  - `result.ok === false`：
    - `errorCode === 'command_result_unknown'` → 立即抛 `BrowserCommandError(error, 'command_result_unknown', errorHint)`（不重试，避免重复副作用）；
    - `error` 匹配 `/duplicate command id/i` 且还有重试次数 → 等 120ms 后重试；
    - `classifyBrowserError(new Error(result.error))` 判定 `retryable` 且还有次数 → 等 `advice.delayMs`（`target-navigation` 500ms / `attach` 600ms）后重试；
    - 否则抛 `BrowserCommandError(result.error, result.errorCode || '', result.errorHint || '')`。
  - 成功直接返回完整响应对象（含 `data`、`page`、`id`、`ok`）。
- **网络异常**：`TypeError`（fetch 失败）或 `AbortError`（超时）→ 等待 400ms 重试；次数耗尽抛 `BrowserCommandError`，code `DAEMON_UNAVAILABLE`，hint 建议运行 `wpro doctor` / `wpro daemon start`。
- 其它异常（逻辑上不可达的兜底）：`RETRY_EXHAUSTED`。

> `classifyBrowserError` 的完整分类见 [errors.md](./errors.md#4-classifybrowsererror)。

### 3.2 其它客户端方法

| 函数 | 请求 | 超时 / 缓存 | 失败行为 |
| --- | --- | --- | --- |
| `ping(timeout=1000)` | `GET /ping` | 1s | 返回 `false` |
| `fetchStatus({timeout=2000, fresh=false})` | `GET /status` | 2s；非 `fresh` 缓存 **1200ms** | 返回 `null` |
| `requestShutdown()` | `POST /shutdown` | 3s | 返回 `false` |
| `fetchLogs()` | `GET /logs` | 2s | 返回 `[]` |

### 3.3 Page 封装（`src/page.js`）

`Page` 把所有浏览器操作统一发往 `sendCommand` / `sendCommandFull`，`_sessionOpts()` 固定携带：

```json
{
  "session": "<session>",
  "surface": "browser | adapter",
  "siteSession": "persistent | ephemeral (可选)",
  "idleTimeout": "秒 (可选)",
  "windowMode": "foreground | background (可选)",
  "contextId": "<id> (可选)"
}
```

`_cmdOpts()` 在此基础上附加 `page`（若已记住上次响应的 `page` targetId）。动作专属字段合并在其后。`goto` 额外执行：导航后注入 `STEALTH_JS` 与 `settleScript`（`exec`）；`stale-page` 错误时清空 `page` 并重试一次 `navigate`。`wait-download` 超时毫秒 `timeoutMs`；`close-window` 请求超时 20s。

---

## 4. 扩展 WebSocket 协议（`/ext`）

### 4.1 握手与连接

- 升级路径必须为 `/ext`，否则返回原始 `HTTP/1.1 404 Not Found` 并断开。
- 升级请求若带 `Origin` 且不以 `chrome-extension://` 开头 → 原始 `HTTP/1.1 403 Forbidden` 并断开（拒绝普通网页伪造扩展）。
- 无 `Origin`（本机进程）或 `chrome-extension://<id>` 允许升级。
- 协议为服务端自实现 RFC6455（`src/ws-server.js`）：支持文本帧（含分片重组）、ping/pong/close 控制帧；服务端收到客户端 ping 自动回 pong；收到 pong 触发内部 `'pong'` 事件。
- **扩展连接流程**（`connectAttempt`）：
  1. 先 `fetch http://localhost:19825/ping`（超时 1s），失败则不连 WS；
  2. 读取/生成 `contextId`（`chrome.storage.local` 键 `opencli_context_id_v1`；不存在时从字符表 `23456789abcdefghjkmnpqrstuvwxyz` 用 `crypto.getRandomValues` 生成 8 位并持久化；存储不可用时回退 `default`）；
  3. 打开 `WebSocket("ws://localhost:19825/ext")`；
  4. `onopen` 后发送 `hello`。

### 4.2 消息类型

**扩展 → daemon**

| 消息 | 结构 | 说明 |
| --- | --- | --- |
| `hello` | `{ type:'hello', contextId, version, compatRange }` | 注册/替换 Profile 连接，记录扩展版本与兼容范围、`lastSeenAt` |
| `log` | `{ type:'log', level:'info'\|'warn'\|'error', msg, ts }` | 扩展 `console.log/warn/error` 被劫持后转发（同时仍输出到扩展 console）；daemon 记为 `[ext] <msg>` |
| 结果消息 | `{ id, ok:true, data, page? }` 或 `{ id, ok:false, error, errorCode?, errorHint? }` | 以 `id` 与 pending 匹配并 resolve HTTP 请求；未知 `id` 被忽略 |
| 其它 | 任意非上述 `type` 且无匹配 `id` | 忽略；非法 JSON 忽略 |

**daemon → 扩展**

- 转发 `/command` 的完整 JSON（含 `id` 与动作字段）。
- WS ping 控制帧（opcode `0x9`），空负载。

### 4.3 心跳与重连

- **daemon 侧心跳**：连接建立后每 **15000ms** 发一个 ping 帧；`missedPongs` 每次 +1，收到 pong 清零。当某次定时触发时 `missedPongs >= 2` → 记录 `warn: [daemon] Extension heartbeat lost, closing connection`，`terminate()` 断开，触发 pending 的断连处理。
- **扩展侧重连**：`onclose` 后 `scheduleReconnect()`，延迟 `min(2000 * 2^(n-1), 5000)` ms，最多 **6** 次「急切」重连（之后由每 0.4 分钟的 `keepalive` alarm 或弹窗/事件触发 `connect()`）。`onerror` 直接 `close()` 走重连。
- **Profile 替换**：同一 `contextId` 新连接 `hello` 时，daemon 关闭旧 socket（日志 `Replacing previous extension socket for profile <id>`），用新连接替换。
- 扩展 Popup 通过 `chrome.runtime.sendMessage({type:'getStatus'})` 获取 `{ connected, reconnecting, contextId, extensionVersion, daemonVersion }`，`daemonVersion` 由扩展 `GET /status`（超时 1.5s，带 `X-OpenCLI: 1`）读取；可复制 `contextId` 供 `--context` 使用。

---

## 5. 扩展动作（`action`）参考

扩展 `handleCommand(cmd)` 入口先处理会话级覆盖，再按 `cmd.action` 分发。所有动作返回 `{ id, ok, ... }`；`pageScopedResult` 会在成功时附带 `page`（该标签页当前 CDP targetId）。未知 action → `{ ok:false, error:'Unknown action: <action>' }`。

**入口公共逻辑**

1. `session = getSessionName(cmd.session)`：空 → `CommandFailure('session_required', 'Browser session is required.', 'Pass a browser session name, ...')`。
2. `surface = cmd.surface === 'adapter' ? 'adapter' : 'browser'`；`leaseKey = <surface>\0<encodeURIComponent(session)>`。
3. 会话级覆盖（存取于该 `leaseKey`）：
   - `windowMode` 为 `foreground|background` → `sessionWindowModeOverrides`；
   - `surface==='adapter'` 且 `siteSession` 为 `persistent|ephemeral` → `sessionLifecycleOverrides`；
   - `idleTimeout > 0`（秒）→ `sessionTimeoutOverrides = idleTimeout*1000`。
4. `resetWindowIdleTimer(leaseKey)`：重置空闲计时/alarm（无会话时不处理）。
5. 分发；捕获到 `CommandFailure` 时把 `errorCode`、`errorHint` 一并返回。

**动作表**

| action | 关键字段 | 行为 | 成功 `data` |
| --- | --- | --- | --- |
| `exec` | `code`（必填）, `page?`, `frameIndex?` | 在页面上下文 `Runtime.evaluate`（`returnByValue:true, awaitPromise:true`）；`frameIndex` 指定跨域 frame（越界报 `Frame index N out of range (...)`）；`surface=browser` 使用更激进的重试 | 求值结果（可为任意 JSON 值） |
| `navigate` | `url`（必填） | 仅允许 `http/https`；复用/创建会话标签页，`chrome.tabs.update` 并等待加载完成（上限 15s，超时返回 `timedOut:true`）；同 URL 且已 complete 直接返回 | `{ url, title, timedOut }` + `page` |
| `tabs` | `op: list\|new\|select\|close`、`url?`、`index?`、`page?` | 列表/新建/切换/关闭会话容器内标签页；`bind` 的 borrowed 会话仅允许 `list`（否则 `bound_tab_mutation_blocked`）；`new` 拒绝非 http/https | `list`: 数组（或 `{tabs}` 由 CLI 包装）；`new/select`: `{ url?, selected? }` + `page`；`close`: `{ closed }` |
| `cookies` | `domain?` 或 `url?`（至少一个） | `chrome.cookies.getAll`；都没有返回 `Cookie scope required: provide domain or url to avoid dumping all cookies` | 数组 `{ name, value, domain, path, secure, httpOnly, expirationDate }` |
| `screenshot` | `format?'png'\|'jpeg'`, `quality?`, `fullPage?`, `width?`, `height?`, `page?` | 必要时 `Emulation.setDeviceMetricsOverride`（全页按 `Page.getLayoutMetrics` 的 `cssContentSize` 或 `contentSize`），`Page.captureScreenshot`，finally 清除覆盖 | base64 字符串 |
| `close-window` | 会话字段 | 释放租约：自有会话关闭标签页并 detach；绑定会话仅 detach | `{ closed: true, session }` |
| `cdp` | `cdpMethod`（必填）, `cdpParams?` | 仅允许 §6 白名单；`cdpParams.sessionId === 'target'` 且 `frameId` 为字符串时路由到该 frame 独立 target（`targetUrl` 作提示，HTTP 超时 30s）；否则剥离 `sessionId/frameId/targetUrl` 后保留 `frameId` 调用 | CDP 返回值 + `page` |
| `set-file-input` | `files: string[]`（必填非空）, `selector?`, `page?` | `DOM.getDocument` + `DOM.querySelector` + `DOM.setFileInputFiles` | `{ count }` + `page` |
| `insert-text` | `text`（必填字符串）, `page?` | CDP `Input.insertText` | `{ inserted: true }` + `page` |
| `bind` | 会话字段 | 在最后聚焦窗口取 active 可调试标签页（否则窗口内第一个可调试页）；绑定 `kind:'bound', owned:false`，无空闲超时；替换先前 borrowed 绑定会 detach 旧页；无可用页 → `errorCode:'bound_tab_not_found'` | `{ url, title, session }` + `page` |
| `network-capture-start` | `pattern?`（`\|` 分隔子串）, `page?` | attach + `Network.enable`，清空/开始捕获 | `{ started: true }` + `page` |
| `network-capture-read` | `page?` | 读取并清空当前 tab 的捕获缓冲 | `{ entries }` + `page` |
| `wait-download` | `pattern?`, `timeoutMs?`（默认 `30000`） | 等待匹配下载完成/中断 | `{ downloaded, id, filename, url, finalUrl, mime, totalBytes, state, danger, error, elapsedMs }` |
| `frames` | `page?` | `Page.getFrameTree` 枚举跨域 frame（跳过同源子帧） | `[{ index, frameId, url, name }]` |

**扩展侧错误语义补充**

- `navigate` / `tabs new` 非 http(s) → `Blocked URL scheme -- only http:// and https:// are allowed`。
- `cookies` 无范围 → 见上表。
- `cdp` 白名单外 → `CDP method not permitted: <method>`；缺少方法 → `Missing cdpMethod`。
- `bind` 后标签页消失 → `CommandFailure('bound_tab_gone', ..., 'Run "webcli browser bind" again, then retry the command.')`；地址不可调试 → `bound_tab_not_debuggable`；`page` 与绑定页不一致 → `bound_tab_mismatch`。
- `tabs` 的 `select/close` 索引无效 → `Tab index N not found`；`select` 缺 index 和 page → `Missing index or page`；`page` 已不存在 → `Page no longer exists`；page 不在自动化容器内 → `Page is not in the automation container`。

---

## 6. CDP 白名单（`CDP_ALLOWLIST`）

`action: "cdp"` 与 `wpro browser cdp` 仅允许以下方法：

```text
Accessibility.enable
Accessibility.getFullAXTree
DOM.enable
DOM.getDocument
DOM.getBoxModel
DOM.getContentQuads
DOM.focus
DOM.querySelector
DOM.querySelectorAll
DOM.scrollIntoViewIfNeeded
DOMSnapshot.captureSnapshot
Input.dispatchMouseEvent
Input.dispatchKeyEvent
Input.insertText
Page.getLayoutMetrics
Page.captureScreenshot
Page.getFrameTree
Page.handleJavaScriptDialog
Runtime.enable
Emulation.setDeviceMetricsOverride
Emulation.clearDeviceMetricsOverride
```

> `Runtime.evaluate` 等其余方法不可通过 `cdp` 调用（页面 JS 求值请走 `exec` / `browser eval`）。

**网络捕获容量限制**

- `CDP_REQUEST_BODY_CAPTURE_LIMIT = 1MB`（1,048,576 字符）：`requestBodyPreview` 截断，`requestBodyTruncated` 标记，`requestBodyFullSize` 记录完整长度；优先 `Network.getRequestPostData` 补全。
- `CDP_RESPONSE_BODY_CAPTURE_LIMIT = 8MB`：`responsePreview` 截断（base64 响应加 `base64:` 前缀），`responseBodyTruncated` / `responseBodyFullSize` 记录。
- 捕获条目字段见 [browser.md](./browser.md#76-network-start-pattern--network-read)。

---

## 7. 会话租约（lease）与容器

### 7.1 租约键与角色

| surface | lease 角色 | 标签组标题 | 默认 windowMode | 默认生命周期 | 默认空闲超时 |
| --- | --- | --- | --- | --- | --- |
| `browser` | `interactive` | `WebCLI Browser` | `foreground`（激活并聚焦窗口） | `persistent` | **600000ms**（10 分钟，交互式） |
| `adapter` | `automation` | `WebCLI Adapter`（兼容旧标题 `WebCLI`） | `background`（不抢焦点） | `ephemeral` | **30000ms** |
| `adapter` + `siteSession: 'persistent'` | `automation` | `WebCLI Adapter` | `background` | `persistent` | **无超时**（`-1`） |
| `bind`（任意 surface） | borrowed 用户标签页 | — | — | `pinned` | **无超时**（`-1`） |

- 同一 `session` 名在 `browser` 与 `adapter` surface 下是**两个独立租约**。
- 优先级：`kind === 'bound'` 永远无超时；`adapter` + persistent 无超时；否则显式 `idleTimeout` 覆盖；否则按 surface 默认。
- 窗口模式/生命周期/超时覆盖保存在会话级 Map 中，后续命令未重新指定时沿用，租约释放后清除。
- 自有标签页位于对应标签组的**自有窗口**中；同角色多个会话可复用同一容器窗口。`foreground` 生效时 `applyOwnedWindowMode` 激活标签页并 `windows.update({state:'normal', focused:true})`。
- 标签页可调试 URL 限定：`http://`、`https://`、`about:blank`、`data:`。

### 7.2 空闲计时与释放

- 每次命令入口 `resetWindowIdleTimer`：清除旧计时，设置 `session.idleTimer = setTimeout(releaseLease(..., 'idle timeout'), timeout)`，并创建 `chrome.alarms`（`opencli:lease-idle:<encoded leaseKey>`）作为 Service Worker 休眠时的兜底；alarm 触发同样 `releaseLease(leaseKey, 'idle alarm')`。持久化 `idleDeadlineAt` 到 `chrome.storage`（键 `opencli_target_lease_registry_v2`），扩展重启/Service Worker 唤醒时 `reconcileTargetLeaseRegistry()` 校验标签页并恢复或按过期时间释放。
- 释放行为 `releaseLeaseUnlocked`：
  - 自有会话：detach 并从映射驱逐标签页，关闭该标签页（`removeTabWithoutSavingGroup`）；若无可复用标签页则移除容器组。
  - 绑定会话（borrowed）：仅 detach，**不关闭用户标签页**。
  - 清理会话及其覆盖项并持久化。
- 浏览器/扩展重启后：`reconcileTargetLeaseRegistry` 读取持久化租约，忽略不再可调试或已不存在的标签页，恢复生命周期覆盖，剩余空闲时间为 0 则按 `reconciled idle expiry` 释放；清理容器组中不再被租用的 `about:blank` 孤儿标签页（`cleanupOrphanedOwnedBlankTabs`）。

---

## 8. 扩展文件结构与加载

- 扩展构建产物：`WebCli_PRO/extension/dist/background.js`（Service Worker，`manifest.json` 为 MV3）。
- 包含 `manifest.json` 的可加载目录是 **`WebCli_PRO/extension`**，不是项目根目录。
- 修改 `extension/icons/*` 或 `background.js` 后，在 `chrome://extensions` 点击该扩展的「重新加载」生效；Popup 可查看当前 `contextId`、扩展版本、daemon 版本与连接状态。
- 修改 `WPRO_DAEMON_PORT` 时需同步替换 `extension/dist/background.js` 顶部硬编码的 `DAEMON_PORT` / `DAEMON_HOST`（当前为 `19825` / `localhost`）。
