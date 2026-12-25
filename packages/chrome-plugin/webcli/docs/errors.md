# 错误码、退出码与排查

实现文件：`src/errors.js`、`bin/wpro.js`、`src/bridge.js`、`src/daemon.js`、`src/page.js`、`src/commands/browser.js`、`extension/dist/background.js`。

---

## 1. 错误类层级

```text
Error
├── CliError(message, code='CLI_ERROR', hint='')             # 通用 CLI 错误基类
│   ├── ArgumentError(message, hint)      → code='ARGUMENT_ERROR'   # 参数/输入值非法
│   ├── UsageError(message, hint)         → code='USAGE_ERROR'      # 命令/子命令/动作未知或用错
│   ├── AuthRequiredError(site, message?, hint?) → code='AUTH_REQUIRED'
│   ├── EmptyResultError(command, message?, hint?) → code='EMPTY_RESULT'
│   └── CommandExecutionError(message, hint) → code='COMMAND_FAILED'
└── BrowserCommandError(message, code='', hint='')           # 浏览器层/daemon 错误（name='BrowserCommandError'）
```

| 类 | 典型抛出位置 | 说明 |
| --- | --- | --- |
| `CliError` | `ensureConsent`（`CONSENT_REQUIRED`）、自定义检查 | 基类；`code` 缺省 `CLI_ERROR` |
| `ArgumentError` | `registry.buildKwargs`、适配器参数校验、`browser` 用法校验 | 退出码 64 |
| `UsageError` | 未知命令/未知子命令/`browser` 未知 action 等 | 退出码 64 |
| `AuthRequiredError` | qqdocs / xiaohongshu 适配器登录检测；默认 hint 提示在浏览器中登录（适配器标签页在 `WebCLI Adapter` 标签组） | 退出码 **2** |
| `EmptyResultError` | 百度/qqdocs/xiaohongshu 提取不到结果 | 退出码 1 |
| `CommandExecutionError` | 适配器业务失败（验证码、限速、只读、追加未生效、页面结构变化等） | 退出码 1 |
| `BrowserCommandError` | `bridge.js`（daemon/HTTP/网络）、`page.js`（定位/输入/提取失败）、`browser.js`（`FIND`/等待/表格/表单） | 无 `code` 时 `bin/wpro.js` 记为 `BROWSER_ERROR`（仅当 `err.code` 为空） |

**错误对象字段**

- `message`：人类可读描述。
- `code`：机器可读错误码（退出码映射依据）。
- `hint`：可选的修复建议；文本模式额外打印一行 `↳ hint`。
- `stack`：仅在 `--debug` / `WPRO_DEBUG=1` 的文本模式下输出。
- `AuthRequiredError.site`：站点标识（如 `qqdocs`、`xiaohongshu`）。

---

## 2. 错误输出格式

入口 `bin/wpro.js` 统一捕获 `runCli` 抛出的异常：

### 2.1 JSON 模式（`--json` / `-j` / `WPRO_JSON` 未支持，仅 flag）

写入 **stdout**，2 空格缩进：

```json
{
  "ok": false,
  "error": "登录态缺失：...",
  "code": "AUTH_REQUIRED",
  "hint": "在浏览器中打开 ... 完成登录后重试"
}
```

- `code`：`err.code || (err.name === 'BrowserCommandError' ? 'BROWSER_ERROR' : 'ERROR')`；`BrowserCommandError` 未设置 code 时为 `BROWSER_ERROR`。
- `hint`：仅非空时出现。
- ⚠️ 部分 `browser` 动作在抛错前已先输出一段 JSON（`table` 无表格时的空结果、`fill-form` 全部字段找不到时的 `{ok:false,...}`），随后才输出上面的错误 JSON。机器解析时应以最后一个 JSON 对象或退出码为准。
- 适配器 `--json` 成功时只输出 `data`，**不会**输出适配器附带的 `text`/`hint`。

### 2.2 文本模式

写入 **stderr**：

```text
✗ <message>
  ↳ <hint>
<stack>          # 仅 --debug 且有 stack 时
```

- `✗` 为红色（受颜色开关控制），`  ↳ ` 为暗色。
- 有些动作会在抛错前向 stderr/stdout 打印额外提示（如 `find` 无结果时 `未发现匹配: <query>`、`table` 空时 `(未发现表格)`）。
- 成功/进度提示走 stdout；警告 `⚠` 与错误 `✗` 走 stderr。

---

## 3. 退出码

`bin/wpro.js` 设置 `process.exitCode`（不强制 `process.exit`）：

| 退出码 | 触发条件 |
| --- | --- |
| `0` | 成功；帮助/版本/列表输出；`doctor` 检查通过 |
| `1` | 其它所有错误：`CONSENT_REQUIRED`、`EMPTY_RESULT`、`COMMAND_FAILED`、`CLI_ERROR`、`BrowserCommandError`（含所有浏览器/daemon 内部错误码）、`ERROR`/`BROWSER_ERROR` 等；`doctor` 中 daemon 或扩展未就绪 |
| `2` | `AUTH_REQUIRED`（需要先在浏览器中登录对应站点） |
| `64` | `ARGUMENT_ERROR` 或 `USAGE_ERROR`（EX_USAGE，参数/用法错误） |

> `wpro doctor` 自行设置退出码：`!alive || !extensionConnected` 时为 1，否则为 0，不受上述错误捕获影响。

---

## 4. `classifyBrowserError`

`src/errors.js` 按错误 `message` 正则归类，供 `bridge.js` 决定是否重试及等待时间，以及 `page.js` 在 `goto` 时识别 `stale-page`：

| kind | 匹配正则（message） | retryable | delayMs | 用途 |
| --- | --- | --- | --- | --- |
| `target-navigation` | `/Inspected target navigated\|Target closed\|Execution context was destroyed\|Navigation rejected/i` | 是 | 500 | `bridge` 自动重试；`page.goto` settle 失败时再试一次；`eval` 等自动重试 |
| `attach` | `/attach failed\|Debugger is not attached\|chrome-extension:\/\//i` | 是 | 600 | `bridge` 自动重试（扩展 attach 抖动） |
| `stale-page` | `/stale page identity\|Page not found: .* stale/i` | 否 | 0 | `page.goto` 清除已记录的 `page` 后重新 `navigate` 一次 |
| `not-debuggable` | `/Cannot debug tab\|not debuggable/i` | 否 | 0 | 仅分类，不自动重试 |
| `bridge-down` | `/Profile .* disconnected\|Extension .*disconnected\|No daemon\|ECONNREFUSED\|fetch failed/i` | 否 | 0 | 仅分类，不自动重试 |
| `unknown` | 其它 | 否 | 0 | 不重试 |

**`bridge.js` 重试策略**（`sendCommandRaw`，`retries` 默认 4）：

1. daemon 返回 `ok:false` 且 `errorCode === 'command_result_unknown'` → **不重试**，立即抛错（防止重复执行有副作用的命令）。
2. `error` 匹配 `/duplicate command id/i` → 等 120ms 重试。
3. `classifyBrowserError` 为 `retryable`（`target-navigation` 500ms / `attach` 600ms）→ 等待后重试。
4. 网络错误（`TypeError` / `AbortError`）→ 等 400ms 重试；耗尽后抛 `DAEMON_UNAVAILABLE`。
5. 其它 `ok:false` 直接抛 `BrowserCommandError(result.error, result.errorCode || '', result.errorHint || '')`。

页面内脚本（`exec`）内部的瞬时导航错误在扩展 `evaluate` 中也有重试：browser surface 更激进（`ensureAttached` 最多 5 次重试、间隔 1500ms；求值 3 次重试），adapter surface 更保守（attach 2 次、间隔 500ms）。`cdp` 同样对 browser surface 使用激进 attach。

---

## 5. 错误码总表

### 5.1 CLI / 业务层（`CliError` 家族）

| code | 典型消息示例 | 退出码 | 常见触发 | 处理建议 |
| --- | --- | --- | --- | --- |
| `CLI_ERROR` | 任意通用 CLI 消息 | 1 | `CliError` 默认 code | 查看消息与 hint |
| `CONSENT_REQUIRED` | 小红书使用声明 + `首次使用 xiaohongshu 适配器需要确认` | 1 | 非交互环境首次调用小红书且未带 `--yes` / `WPRO_YES=1`；或交互回答非 `yes`（`用户未确认，操作取消。`） | 运行 `wpro consent xiaohongshu --yes`，或在命令加 `--yes` |
| `ARGUMENT_ERROR` | `缺少必填参数...`、`--limit` 非法、`无法识别的腾讯文档目标: ...`、`请提供腾讯文档 URL/ID，或先运行 wpro qqdocs open <url>`、`无法识别的小红书笔记链接/ID`、`浏览器动作缺少必填参数` 等 | 64 | 适配器参数校验、`buildKwargs`、浏览器动作用法检查 | 按 `--help` 补齐参数；检查数值范围/URL/ID |
| `USAGE_ERROR` | `未知命令: ...`、`未知站点: ...`、`未知 daemon 子命令: ...`、`用法: wpro browser <session> network start ...` | 64 | 命令不存在、子命令/动作未知、help 之外缺失必需子命令 | 运行 `wpro list`、`wpro <site> --help`、`wpro browser --help` |
| `AUTH_REQUIRED` | `腾讯文档未登录...`、`小红书未登录...`、`登录态缺失：<site> 需要先在浏览器中完成登录` | 2 | 登录墙/被重定向到登录页；默认 hint 提示在 `WebCLI Adapter` 标签组对应的浏览器会话中登录 | 打开对应站点登录（建议小号）；用 `wpro qqdocs status` 检查登录态；注意 `xiaohongshu note` 超时且页面有登录提示时也按 `AUTH_REQUIRED` 处理 |
| `EMPTY_RESULT` | `百度搜索未返回结果`、`未读取到文档列表`、`未能提取到文档内容`、`小红书搜索/笔记未返回结果` 等 | 1 | 页面无结果、DOM 改版、被风控降级、提取超时 | 用 `wpro browser text/html` 查看实际页面；确认登录态/网络；降低频率后重试 |
| `COMMAND_FAILED` | 百度安全验证、空关键词、文档不存在/无权限、只读不可追加、追加后未检测到变化、创建未跳转、小红书验证码/限速、未找到搜索框等 | 1 | 适配器 `CommandExecutionError` 与部分 `CommandFailure` 透传 | 按消息/hint 处理：人工完成验证、等待限速、确认编辑/查看权限、检查页面结构 |

### 5.2 浏览器动作 / 页面脚本层（`BrowserCommandError`、`page.js`、`browser.js`）

| code | 典型消息 | 触发动作 | 处理建议 |
| --- | --- | --- | --- |
| `INVALID_URL` | `仅允许 http/https URL，收到: ...` | `open` / `goto`（以及 `tabs new` 由扩展报 `Blocked URL scheme`） | 仅使用 `http://` / `https://` |
| `TARGET_NOT_FOUND` | `未找到目标: ...`、`未找到匹配元素: ...` | `find` 无匹配；`click/dblclick/hover/focus/fill/type/select/check/uncheck/clear/value/submit/upload/drag` 定位失败 | 先 `wpro browser state` 或 `find`，用引用编号/更精确的 `css=`/`text=` |
| `CLICK_FAILED` | `点击失败: ...`、`双击失败: ...`、disabled 元素 | `click` / `dblclick` | 检查元素是否被覆盖/禁用，可加 `--js` |
| `FILL_FAILED` | `填充失败: ...`、`Element is a <select>; use the "select" command instead`、`Target is not fillable` | `fill` | `<select>` 用 `select`；确认元素可输入 |
| `TYPE_FAILED` | `无法聚焦目标: ...`、`输入失败: ...` | `type` | 确认目标可聚焦/可输入；先用 `click`/`focus` |
| `SELECT_FAILED` | `选择失败: ...`（选项不存在/非 select） | `select` | 查看 `forms` 中的 `options` 值 |
| `CHECK_FAILED` | `操作失败: ...` | `check` / `uncheck` | 确认复选框/`aria-checked` 元素 |
| `READ_VALUE_FAILED` | `无法读取 <target>` | `value` | 目标不存在或读取异常 |
| `SUBMIT_FAILED` | `提交失败: ...` / 未找到可提交对象 | `submit` | 指定按钮/表单 target，或先 `forms` 查看 |
| `CLEAR_FORM_FAILED` | `clear-form 失败` | `clear-form` | 检查 `--form` 索引 |
| `FILL_FORM_FAILED` | `fill-form 失败`、`Form index N not found (form_count=...)` | `fill-form` | 用 `forms --json` 确认表单序号与字段名 |
| `FIELDS_NOT_FOUND` | `所有字段均未找到: <keys>`（hint：`先运行 wpro browser forms 查看表单字段名`） | `fill-form` 全部 key 未匹配（`--json` 会先输出 `{ok:false,...}`） | 用 `forms` 获取字段名/label，或使用 `css=` 选择器 key |
| `EXTRACT_FAILED` | `未找到可提取的内容`、`Invalid selector`、`Selector not found` | `extract` | 检查 `--selector`；页面可能未加载完成 |
| `TEXT_FAILED` / `HTML_FAILED` | 选择器无效/不存在 | `text` / `html` | 检查选择器或省略以取整页 |
| `TABLES_FAILED` / `LINKS_FAILED` | 选择器非法/不存在 | `table` / `links` | 修正 `--selector` |
| `NO_TABLES` | `页面中未找到表格`（hint：`可尝试 --selector 或先 wait 等待页面加载`） | `table` / `tables` | 等待加载或用 `--selector` 限定 |
| `FILE_NOT_FOUND` | `文件不存在: <path>` | `upload` | 传入存在的本地文件路径 |
| `UPLOAD_TARGET_NOT_FOUND` | `未找到上传控件: ...` | `upload` | 目标需为可定位的 `input[type=file]` 或上传按钮 |
| `DRAG_TARGET_NOT_FOUND` | `未找到拖拽起点/终点: ...` | `drag` | 修正起点/终点 target |
| `DRAG_FAILED` | `拖拽失败` | `drag`（原生与 JS 回退均失败） | 尝试 `--exact` 或换定位方式 |
| `WAIT_ARG_REQUIRED` | `wait 需要指定 selector / text / time / url / fn / download 之一` | `wait` 缺少条件 | 参考 `browser.md §4.16` |
| `WAIT_TIMEOUT` | `等待超时（<ms>ms）: <kind>=<value>` | `wait selector/text/url/fn` 超时 | 增加 `--timeout`、检查页面是否已加载/条件写法 |
| `DAEMON_START_FAILED` | `无法启动本地 bridge daemon（端口 N）。请查看日志 ...` | 自动拉起 daemon 超时 | 查看 `~/.webcli-pro/daemon.log`；检查端口占用；手动 `wpro daemon start` |
| `DAEMON_UNAVAILABLE` | `无法连接本地 bridge daemon（http://127.0.0.1:19825）：...`（hint：`wpro doctor` / `wpro daemon start`） | `/command` 网络错误重试耗尽 | 启动 daemon，确认端口未被占用 |
| `BAD_DAEMON_RESPONSE` | `daemon 返回了非法响应（HTTP <status>）` | `/command` 响应非 JSON | 检查占用 19825 端口的进程或代理 |
| `RETRY_EXHAUSTED` | `sendCommand: 重试次数耗尽` | 兜底（正常路径不应到达） | 重试或查看 daemon 日志 |

### 5.3 daemon / 扩展传输错误码（`/command`、WS 断连、心跳）

这些错误码出现在 `/command` 响应体 `errorCode` 或 `BrowserCommandError.code` 中，退出码均为 1：

| errorCode | HTTP | 含义 | 处理建议 |
| --- | --- | --- | --- |
| `extension_disconnected` | 503（命令未下发时）/ 502（已下发前断连） | 没有扩展连接到 daemon，或命令尚未 send 扩展就断连 | 在 Chrome 加载 `WebCli_PRO/extension` 并确认启用；`wpro doctor` |
| `profile_disconnected` | 503 | 显式指定的 `contextId`（`--context` / 配置）对应 Profile 未连接 | 打开对应 Chrome Profile 的扩展；用 `wpro --context <id>` 前先在 `/status.profiles` 确认 |
| `profile_required` | 409 | 多个 Profile 同时在线且未指定 `--context` | 按 hint 使用 `--context <id>`（可用 `wpro doctor --json` 或 Popup 查看 contextId） |
| `command_timeout` | 408 | daemon 等待扩展结果超时（默认 120s；`timeout` 字段单位秒） | 增大 `--timeout` / 检查页面是否卡住/弹窗；见 `daemon-protocol.md §2.4` |
| `daemon_shutdown` | 502 | daemon 关闭时仍在 pending 的命令 | `wpro daemon start` 后重试 |
| `command_result_unknown` | 502 / WS 断连 | 命令**已下发给扩展**后扩展断连或结果丢失，无法确定是否执行 | **不要盲目重试有副作用的命令**（如 `create`/`append`）；先检查目标页面/文档状态；重新执行前确认扩展已重连（`wpro doctor`） |
| `daemon.log` 中的 `[daemon] Extension heartbeat lost, closing connection` | — | 连续 2 次（每次间隔 15s）未收到扩展 pong，daemon 主动断开 | 扩展 Service Worker 可能休眠/被杀；重新加载扩展或重启 daemon |

> 其它传输层错误没有 `errorCode`：`/command` 返回 `502` 不带 `errorCode`（WS 发送同步异常），或 `400` / `413` / `403` / `404` / `500`（见 [daemon-protocol.md](./daemon-protocol.md#2-http-接口)）。

### 5.4 扩展业务错误码（`CommandFailure` → 透传为 `errorCode` / `errorHint`）

| errorCode | 含义 | 触发 | 处理建议 |
| --- | --- | --- | --- |
| `session_required` | 命令缺少 `session` | 扩展 `getSessionName` | 传会话名（`browser` 默认 `default`，适配器默认站点名） |
| `bound_tab_not_found` | `bind` 时当前聚焦窗口没有可调试标签页（http/https/about:blank/data） | `browser bind` | 聚焦一个 http(s) 标签页后重试 |
| `bound_tab_mutation_blocked` | 绑定会话禁止 `tabs new/select/close` | borrowed 会话执行 `tabs` 非 list | 解除绑定或换用独立 session |
| `bound_tab_gone` | 绑定标签页已不存在 | 绑定后关闭标签页或重启浏览器导致丢失 | 重新 `bind`（hint：`Run "webcli browser bind" again, then retry the command.`） |
| `bound_tab_not_debuggable` | 绑定标签页 URL 不可调试 | 导航到 `chrome://` 等页面 | 切回 http(s) 页面或重新 `bind` |
| `bound_tab_mismatch` | 透传的 `page` 不是当前绑定标签页 | 多标签页场景 page 失效 | 重新 `bind` 或清除会话 `page` |
| `bound_window_operation_blocked` | 绑定会话不拥有自动化标签页租约却执行需新建/操作自有窗口的动作 | borrowed 会话上调用 `navigate`/`tabs new` 等需要容器窗口的路径 | 使用独立 session 或先解绑 |

### 5.5 扩展返回的纯文本错误（无 `errorCode`，`BrowserCommandError.code` 为空 → 退出码 1）

| 消息模式 | 触发 |
| --- | --- |
| `Unknown action: <action>` | `/command` 的 `action` 不在扩展支持列表 |
| `Missing code` | `exec` 无 `code` |
| `Frame index N out of range (M cross-origin frames available)` | `exec` 的 `frameIndex` 越界 |
| `Missing index or page` / `Page no longer exists` / `Page is not in the automation container` / `Tab index N not found` | `tabs` 参数/状态错误 |
| `Blocked URL scheme -- only http:// and https:// are allowed` | 扩展 `navigate` / `tabs new` 拒绝非 http(s) URL |
| `Browser session is required.` | 同 `session_required` |
| `Cookie scope required: provide domain or url to avoid dumping all cookies` | `cookies` 既无 `domain` 也无 `url` |
| `CDP method not permitted: <method>` / `Missing cdpMethod` | `cdp` 白名单外或缺少方法 |
| `Missing or empty files array` / `Missing text payload` / `Missing url` | 对应动作缺必填字段 |
| `Session "<s>" is bound to a user tab and does not own an WebCLI tab lease.` | 绑定会话执行需要自有租约的操作 |
| `Page not found: <targetId> — stale page identity` | 记录的 `page` target 已失效（`goto` 会自动清空重试一次；其它动作直接报错，重新执行 `state`/`open` 即可） |
| `attach failed` / `Debugger is not attached` / `Cannot debug tab` | CDP 附加失败（可能扩展刚重载或标签页正在关闭）；bridge 对前两者自动重试 |
| `CDP method not permitted`、页面内 JS 异常堆栈 | 页面脚本执行异常，按消息排查 |

---

## 6. 常见排查路径

### 6.1 先跑诊断

```bash
wpro doctor
wpro doctor --json        # { checks, status, adaptersDir, homeDir }
wpro daemon status --json # 直接看 /status 响应
wpro daemon logs --json   # 最近 300 条 daemon 与扩展日志
WPRO_DAEMON_VERBOSE=1 wpro daemon restart   # 把日志同时写到 ~/.webcli-pro/daemon.log
```

`doctor` 检查项：Node.js（≥20）、Bridge daemon、`/status`、Chrome 扩展连接、站点适配器、适配器目录、用户数据目录、`xiaohongshu` 风险确认与限速、适配器加载失败。`doctor` 退出码 1 当且仅当 daemon 未运行或扩展未连接。

### 6.2 「无法连接本地 bridge daemon」/ `DAEMON_UNAVAILABLE` / `DAEMON_START_FAILED`

1. 确认没有其它进程占用 `19825`：`lsof -nP -iTCP:19825 -sTCP:LISTEN`。
2. 查看 `~/.webcli-pro/daemon.log`。
3. `wpro daemon restart`；若仍失败，检查 `WPRO_DAEMON_PORT` / `OPENCLI_DAEMON_PORT` 与扩展硬编码端口 19825 是否一致。
4. 若 19825 上是旧版/其它 WebCLI daemon（日志中版本号与源码 `VERSION=1.0.0` 不同属正常），确认其提供了 `X-OpenCLI` 兼容接口即可复用；否则停掉旧进程后重启。

### 6.3 「No browser extension connected」/ `extension_disconnected`

1. 打开 `chrome://extensions`，确认已加载 `WebCli_PRO/extension`（包含 `manifest.json` 的目录，而非项目根目录）并处于启用状态。
2. 点击扩展图标确认 Popup 显示已连接及 `contextId`；修改图标/代码后需点击「重新加载」。
3. 扩展先探活 `/ping` 再连 WS；若 daemon 晚于扩展启动，等待 `keepalive` alarm（每 0.4 分钟）或重载扩展触发重连。
4. 检查扩展日志：`wpro daemon logs` 中 `[ext] ...` 行。

### 6.4 `profile_required` / `profile_disconnected`

- 多个 Chrome Profile 同时连接时，`--context <id>` 或 `WPRO_CONTEXT_ID` 指定；`wpro context <id>` 可写入配置作为默认。
- `contextId` 可在扩展 Popup 复制，或 `wpro doctor --json` 的 `status.profiles[].contextId` 查看。
- 指定后仍报 `profile_disconnected`：该 Profile 的扩展没有连接（窗口未打开/扩展被禁用/Service Worker 被终止）。

### 6.5 登录类（`AUTH_REQUIRED`，退出码 2）

- `qqdocs`：在浏览器 `https://docs.qq.com/desktop/` 用 QQ/微信扫码登录（支持中英文界面）；`wpro qqdocs status` 确认 `logged_in: true`。适配器使用独立 `WebCLI Adapter` 标签组后台窗口，但登录态来自同一 Chrome Profile 的 Cookie。
- `xiaohongshu`：在普通 Chrome 窗口（或适配器后台窗口）打开 `https://www.xiaohongshu.com` 登录（建议小号）；确认未触发验证码。适配器默认持久化会话（`siteSession: persistent`），无空闲超时，登录后可复用。
- 多 Profile 场景请确认 `--context` 指向已登录的 Profile。

### 6.6 风控、验证码与限速

- **百度**：出现 `百度安全验证` / `请输入验证码` → 暂停自动化，在浏览器中人工完成验证后重试；降低调用频率。
- **小红书**：
  - 未确认：`CONSENT_REQUIRED` → `wpro consent xiaohongshu --yes`（或命令加 `--yes`）。
  - 限速：`COMMAND_FAILED` 且提示「今日调用次数已达上限」或「请 N 秒后重试」→ 等待或调整 `~/.webcli-pro/rate-limit-config.json`（如 `{ "xiaohongshu": { "minIntervalMs": 30000, "dailyLimit": 20 } }`；`0` 表示关闭对应限制）；`wpro rate-limit status` / `wpro rate-limit reset xiaohongshu`。
  - 验证码/访问受限：`COMMAND_FAILED`，暂停自动化并手动处理。
- **腾讯文档**：`文档不存在/已被删除/没有权限/链接已失效` → `COMMAND_FAILED`；`append` 只读/表格/幻灯片不支持 → 按 hint 确认编辑权限。

### 6.7 `command_result_unknown` / `command_timeout`

- `command_result_unknown`：扩展在执行期间断连（重载扩展、Service Worker 被终止、Chrome 崩溃）或心跳丢失被 daemon 主动断开。命令可能已经生效，**先人工核实结果再决定是否重试**（尤其 `qqdocs create/append`、`browser submit/fill-form --submit`）。
- `command_timeout`：daemon 等了 `timeout` 秒（默认 120s）无结果。检查页面是否卡在弹窗/验证码/慢加载；`browser wait` 的超时由 `--timeout`（默认 10000ms）控制，与命令级 120s 是两套超时。

### 6.8 页面类错误（`TARGET_NOT_FOUND`、`stale-page`、`WAIT_TIMEOUT`）

- 先 `wpro browser url` / `title` 确认页面正确；再 `wpro browser state --max 200` 获取最新引用编号（每次 `state`/`find`/`forms` 会重写 `data-wpro-ref`）。
- 引用失效（如 SPA 重渲染）时重新 `state`；`stale page identity` 表示记录的 CDP target 已失效，`goto` 会自动清空重试一次，其它动作重新执行即可。
- 等待类问题优先显式 `wpro browser wait selector <S> --timeout 15000` 或 `wait text <T>`；跨域 iframe 可先用 `wpro browser frames` 取 `frameId`，再通过 `wpro browser cdp <method> '{"frameId":"...","sessionId":"target"}'` 路由（`exec` 的 `frameIndex` 字段仅在直接调用 `/command` 时可用，CLI 尚未暴露）。
- 弹窗阻塞：`wpro browser dialog accept|dismiss` 处理 JS 对话框。
- 调试单步：`WPRO_DEBUG=1 wpro browser <action> ...` 可看到完整堆栈。

### 6.9 维护与缓存

- 适配器/脚本改动后：`WPRO_NO_CACHE=1 wpro ...` 绕过 ESM 模块缓存；`WPRO_DEBUG=1 wpro list` 查看适配器加载失败堆栈。
- 数据隔离：`WEBCLI_PRO_HOME` 可整体重定向 `~/.webcli-pro`（配置、确认、限速状态、`qqdocs-last.json`、日志、PID）。
- 重置风险确认/限速状态：`wpro consent revoke xiaohongshu`、`wpro rate-limit reset xiaohongshu`。

---

## 7. 快速对照：错误 → 首个动作

| 看到的现象 | 第一件事 |
| --- | --- |
| 任何浏览器命令失败 | `wpro doctor` + `wpro daemon logs` |
| 退出码 2 / `AUTH_REQUIRED` | 对应 Chrome Profile 登录站点后重试 |
| 退出码 64 | `wpro <site> <cmd> --help` 或 `wpro browser --help` 核对用法 |
| `CONSENT_REQUIRED` | `wpro consent xiaohongshu --yes` |
| `COMMAND_FAILED`（限速/验证码） | 等待冷却或人工完成验证；`wpro rate-limit status` |
| `TARGET_NOT_FOUND` / stale page | `wpro browser state` 重新拿引用编号；必要时 `reload` |
| `command_result_unknown` | 先人工确认副作用结果，不要盲目重试 |
| `CDP method not permitted` | 仅使用白名单方法；页面 JS 改用 `wpro browser eval` |
| `EMPTY_RESULT` | `wpro browser text` / `html` 查看实际页面，确认登录与 DOM |
