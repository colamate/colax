# CLI 参考（全局命令、选项、输出与扩展）

实现文件：`bin/wpro.js`、`src/router.js`、`src/registry.js`、`src/discovery.js`、`src/config.js`、`src/format.js`。

## 1. 调用语法

```bash
wpro [全局选项] <站点> <命令> [位置参数...] [选项...]
wpro [全局选项] browser [<session>] <动作> [参数...] [选项...]
wpro <全局命令> [子命令/参数...] [选项...]
```

- `wpro` 是 `bin/wpro.js` 的全局命令名；未 `npm link` 时使用 `node bin/wpro.js`。
- 全局选项可出现在命令行任意位置（解析器逐 token 扫描，不区分前后）。
- 入口 `bin/wpro.js`：

```js
try {
  await runCli(process.argv.slice(2));
} catch (err) {
  // 输出错误并设置 process.exitCode
}
```

## 2. 参数解析规则（`parseArgs`）

`src/router.js` 中的 `parseArgs(argv)` 规则：

1. **分隔符 `--`**：其后的所有 token 一律作为位置参数，不再解析为 flag。
2. **长选项**：
   - `--key=value` 直接取值（即使 `key` 是布尔 flag）。
   - `--key value`：若 `key` 在布尔 flag 集合中，或者下一个 token 不存在，或者下一个 token 以 `-` 开头且不是负数（`/^-\d/`），则值为 `true`；否则消费下一个 token 作为值。
   - 同名长选项重复出现时，值会合并为数组（`--field` 永远收集为数组）。
3. **短选项**：仅支持单字符形式，映射关系：
   - `-h` → `--help`
   - `-V` → `--version`
   - `-y` → `--yes`
   - `-j` → `--json`
   - 其他未知短选项按布尔 `true` 存入 `flags[short]`。
   - 不支持 `-abc` 组合短选项（会被整体当作名为 `abc` 的短选项，值为 `true`）。
4. **负数位置参数**：以 `-` 开头但匹配 `/^-\d/`（如 `-5`）视为位置参数。
5. **可重复 flag**：`--field key=value --field k2=v2` 收集为数组。
6. **布尔 flag 白名单**（`BOOLEAN_FLAGS`，决定 `--flag value` 是否消费下一个参数）：

```
json j yes y debug help h version V no-color
exact js blur full clear submit wait no-wait quiet
force all raw pretty verbose open nowait brief concise
headed refresh no-cache reverse include-links new dry-run
```

> 注意：`--clear`、`--exact`、`--full`、`--js` 等在此白名单中，因此 `--clear false` 中的 `false` 会被当作**位置参数**而不是 `--clear` 的值；如需传字符串值请用 `--flag=value`。

7. **`applyGlobals(flags)`** 将以下 flag 写入 `runtime`（`src/config.js`）：

| Flag | 写入 runtime | 说明 |
| --- | --- | --- |
| `--json` / `-j` | `runtime.json = true` | 输出 JSON |
| `--format json` | `runtime.json = true` | 等价 `--json`（注意 `--format` 也用于 `extract`/`screenshot` 的子参数） |
| `--debug` | `runtime.debug = true` | 打印错误堆栈 |
| `--yes` / `-y` | `runtime.yes = true` | 自动确认（含风险声明） |
| `--no-color` | `runtime.color = false` | 关闭 ANSI 颜色 |
| `--context <id>` | `runtime.contextId = String(...)` | 指定 Profile |
| `--session <name>` | `runtime.session = String(...)` | 指定会话名 |
| `--window <mode>` | `runtime.windowMode = String(...)` | `foreground` \| `background` |
| `--timeout <ms>` | `runtime.timeoutMs = Number(...)`（仅有限正数生效） | 目前仅 `browser wait` 读取该 flag 作为默认超时 |

## 3. 全局选项

| 选项 | 类型 | 说明 |
| --- | --- | --- |
| `--json`, `-j` | bool | 以 JSON 输出结果；错误也以 JSON 输出到 stdout |
| `--session <name>` | string | 会话名。`browser` 默认 `default`；适配器默认使用 `cmd.site`；也可通过 `browser <session>` 首个位置参数指定 |
| `--context <id>` | string | 指定浏览器 Profile 的 `contextId`（多 Profile 连接同一 daemon 时必须指定） |
| `--window <mode>` | string | 自动化窗口模式：`foreground`（前台正常窗口）或 `background`（最小化、不抢焦点） |
| `--timeout <ms>` | number | 超时（毫秒）。当前实际读取位置：`browser wait` 作为条件等待默认超时（默认 `10000`） |
| `--yes`, `-y` | bool | 跳过确认；首次使用需风险确认的站点会被自动记录为已确认 |
| `--debug` | bool | 输出错误堆栈；适配器加载失败详情也通过 `WPRO_DEBUG` 打印 |
| `--no-color` | bool | 关闭颜色；非 TTY 输出或 `NO_COLOR` 环境变量也会关闭 |
| `--help`, `-h` | bool | 查看帮助；不同位置行为见下 |
| `--version`, `-V` | bool | 输出 CLI 版本（及 daemon 状态）；等价于子命令 `version` |

### 帮助触发规则

- `wpro`（无位置参数）：打印主帮助。
- `wpro help [site|command...]`：等价于在后续参数末尾追加 `--help` 递归调用。
- `wpro --help`：打印主帮助。
- `wpro browser --help` / `wpro browser help` / `wpro b --help`：打印 `BROWSER_HELP`。
- `wpro <site> --help`：打印站点帮助；`wpro <site> <command> --help` 打印命令帮助。
- `wpro daemon --help` / `wpro consent --help` / `wpro list --help` 各自输出简短用法（`doctor` / `rate-limit` 无专门 help 分支，`--help` 会按常规执行）。

## 4. 全局命令

### 4.1 `help`

```bash
wpro help
wpro help browser
wpro help baidu
wpro help baidu search
wpro baidu search --help
```

### 4.2 `version`（别名：`--version` / `-V`）

```bash
wpro version
wpro --version
wpro version --json
```

- 文本输出：

```
WebCli_PRO 1.0.0
daemon: 1.0.0 (pid 12345) · 扩展: 已连接
```

  daemon 未运行时仅输出第一行。

- JSON 输出：

```json
{
  "version": "1.0.0",
  "daemon": { "...": "GET /status 的完整响应；未运行时为 null" }
}
```

`version` 通过 `fetchStatus({ timeout: 1000 })` 获取 daemon 状态，不强制刷新。

### 4.3 `list`（别名：`sites`）

```bash
wpro list
wpro list --json
```

列出所有已加载适配器与命令（内置 + 用户 `clis/`）。文本模式按站点输出表格（命令、访问、说明、示例）；`--debug` 时额外打印适配器加载失败警告。

JSON 结构（`list --json`）：

```json
{
  "sites": {
    "baidu": [
      {
        "name": "search",
        "aliases": ["s"],
        "description": "百度网页搜索（公开页面，无需登录）",
        "access": "read",
        "strategy": "public",
        "siteSession": undefined,
        "domain": "www.baidu.com",
        "example": "wpro baidu search \"WebCli_PRO\" --limit 5 --json",
        "args": [
          { "name": "query", "positional": true, "required": true, "type": undefined, "default": undefined, "help": "搜索关键词" },
          { "name": "limit", "positional": false, "required": false, "type": "int", "default": 10, "help": "返回结果数（1-50）" }
        ]
      }
    ],
    "qqdocs": [],
    "xiaohongshu": []
  },
  "loadErrors": []
}
```

> JSON 中值为 `undefined` 的字段会被 `JSON.stringify` 省略。

### 4.4 `doctor`

```bash
wpro doctor
wpro doctor --json
```

检查项（`checks` 数组，每项 `{ name, ok, detail, hint }`）：

| 检查项 | OK 条件 | detail 示例 |
| --- | --- | --- |
| `Node.js` | 主版本 >= 20 | `v22.x.x` |
| `Bridge daemon` | `GET /ping` 在 1500ms 内成功 | `http://127.0.0.1:19825` |
| `daemon /status` | `/status` 可读取 | `v1.0.0 pid=12345` |
| `Chrome 扩展连接` | `status.extensionConnected === true` | `contextId=abcd1234 · v1.0.20` |
| `站点适配器` | 至少加载 1 个站点 | `3 个站点 / 11 条命令` |
| `适配器目录` | 恒为 true | `.../WebCli_PRO/adapters` |
| `用户数据目录` | 恒为 true | `~/.webcli-pro` |
| `xiaohongshu 风险确认` | 恒为 true（仅提示状态） | `已确认` / `未确认（首次使用会提示）` |
| `xiaohongshu 限速` | 已确认时才出现 | `可调用（间隔 15s / 每日 30 次）` 或 `冷却中：...` |
| `适配器加载失败` | 仅加载失败时出现，`ok: false` | `<file>: <error>` |

- 退出码：`!alive || !st?.extensionConnected` 时 `process.exitCode = 1`，否则 `0`。
- JSON 输出：

```json
{
  "checks": [
    { "name": "Node.js", "ok": true, "detail": "v22.14.0", "hint": "" }
  ],
  "status": { "...": "/status 响应或 null" },
  "adaptersDir": "/abs/path/adapters",
  "homeDir": "/Users/xxx/.webcli-pro"
}
```

### 4.5 `daemon`

```bash
wpro daemon status [--json]
wpro daemon start [--json]
wpro daemon stop [--json]
wpro daemon restart [--json]
wpro daemon logs [--json]
wpro daemon --help
```

| 子命令 | 行为 | JSON 输出 |
| --- | --- | --- |
| `status`（默认） | `GET /status?fresh`，未运行输出提示文本 | 运行中：`/status` 原始对象；未运行：文本提示（`printDaemonStatus(null)`，不输出 JSON） |
| `start` | `ensureDaemon()`：先 ping，未运行则 detached 方式 spawn `src/daemon.js`，等待最多 4 秒 ping 成功；随后 `GET /status` | `{ "started": true/false, "url": "http://127.0.0.1:19825", "status": { ... } }` |
| `stop` | `POST /shutdown`，随后最多等待 3 秒确认 ping 失败 | `{ "stopped": true/false }` |
| `restart` | 先 `POST /shutdown` 并等待停止，再 `ensureDaemon()` 并读取状态 | `{ "started": true/false, "url": "...", "status": { ... } }` |
| `logs` | `GET /logs` 拉取 daemon 内存日志（最多 300 条），文本输出 `时间 级别 消息` | 日志数组 `[{ "ts": 1700000000000, "level": "info", "msg": "..." }]` |

- `ensureDaemon` 会把 daemon 的 stdout/stderr 追加写入 `~/.webcli-pro/daemon.log`，启动环境变量包含 `WPRO_DAEMON_PORT`。
- 若 4 秒内无法启动，抛出 `BrowserCommandError`，code `DAEMON_START_FAILED`，提示查看日志路径。
- `daemon status` 未运行时文本会给出启动提示；扩展未连接时会额外列出检查清单。
- `daemon status` 文本字段：状态、URL、PID、版本（`daemon x · 扩展 vY`）、扩展连接（含 contextId）、Profiles、运行时长、内存、待处理命令。

### 4.6 `consent`

用于敏感站点（当前内置仅 `xiaohongshu`）的首次使用风险确认，记录在 `~/.webcli-pro/consent.json`。

```bash
wpro consent                      # 等价 list
wpro consent list                 # 列出已确认站点（别名 status）
wpro consent grant <site>         # 直接记录已确认（不打印声明）
wpro consent revoke <site>        # 撤销确认
wpro consent <site> [--yes]       # 同 ensureConsent：已确认直接通过；--yes/WPRO_YES 自动记录
```

- `consent <site>` 未带 `--yes` 且 stdin 是 TTY：在 stderr 打印声明，交互询问输入 `yes` 才确认；否则抛 `CliError`，code `CONSENT_REQUIRED`（退出码 1）。
- 非交互环境（AI / 管道）未带 `--yes`：直接抛 `CONSENT_REQUIRED`，错误文本含声明与提示 `wpro consent <site> --yes`。
- `consent list --json` 输出 `consent.json` 原对象：`{ "xiaohongshu": { "agreedAt": "2026-..." } }`。
- `consent revoke` 缺少 site 抛 `ARGUMENT_ERROR`。

### 4.7 `rate-limit`（别名：`ratelimit`）

```bash
wpro rate-limit                     # 等价 status
wpro rate-limit status [--json]
wpro rate-limit check <site> [--json]
wpro rate-limit record <site>
wpro rate-limit reset [site]
```

- 默认限速配置（`src/rate-limit.js`）：

| 站点 | `minIntervalMs` | `dailyLimit` | 默认说明 |
| --- | --- | --- | --- |
| `xiaohongshu` | `15000` | `30` | 两次调用间隔 >= 15s，每天最多 30 次 |
| 其他站点（兜底） | `1000` | `200` | 内置适配器当前未主动调用限速检查 |

- 可通过 `~/.webcli-pro/rate-limit-config.json` 覆盖，如：

```json
{
  "xiaohongshu": { "minIntervalMs": 30000, "dailyLimit": 20 }
}
```

- `status --json`：

```json
{
  "configFile": "/Users/xxx/.webcli-pro/rate-limit-config.json",
  "stateFile": "/Users/xxx/.webcli-pro/rate-limit-state.json",
  "rows": [
    {
      "site": "xiaohongshu",
      "minIntervalMs": 15000,
      "dailyLimit": 30,
      "todayCount": 0,
      "lastAt": "2026-12-25 10:00:00",
      "commands": 2
    }
  ]
}
```

- `check <site> --json` 输出 `{ "allowed": true }` 或 `{ "allowed": false, "message": "...", "retryAfterMs": 12345 }`。
- `record <site>`：把当天计数 +1 并刷新 `lastAt`（按 UTC 日期 `YYYY-MM-DD` 计数）。
- `reset [site]`：清除指定站点或全部站点的状态。
- `check` / `record` 缺少 site 抛 `ARGUMENT_ERROR`。

## 5. 站点适配器命令调用

`runSiteCommand(site, name, rest, flags)`：

1. 解析命令定义（支持别名），找不到时抛 `USAGE_ERROR`（站点不存在/命令不存在分别提示可用项）。
2. `flags.help` 时输出命名帮助并返回。
3. `buildKwargs(cmd, rest, flags)` 生成参数对象（规则见 §7）。
4. 构造 `Page(session, { surface: 'adapter', siteSession: cmd.siteSession, windowMode: cmd.windowMode || flags.window || runtime.windowMode, contextId: flags.context || runtime.contextId, timeoutSec: cmd.timeoutSeconds })`。
   - 适配器会话名默认 `cmd.site`（如 `qqdocs`、`xiaohongshu`、`baidu`），可用 `--session` 覆盖。
5. `await cmd.func(page, kwargs)`，结果交给 `renderAdapterResult`。

### 适配器结果渲染规则（`renderAdapterResult`）

适配器 `func` 的返回值可以是裸数据或「信封对象」。信封判定：是对象、非数组，且包含 `data` / `rows` / `text` 之一。

- `--json`：输出信封中的 `data`（若存在），否则输出整个结果。**不输出** `text`、`columns`、`rows`、`title`。
- 信封且 `text` 为字符串：直接输出 `text`；随后若 `rows` 与 `columns` 都存在，再追加渲染表格。
- 信封且 `columns` 与 `rows` 存在：先输出 `title`（如为真），再渲染表格。
- 裸数组：按 `cmd.columns`（若定义）或首行对象键（最多 8 列）渲染表格；数组元素为原始值时转为 `{ value }` 单列。
- 裸对象：输出 `title`（若有）后按 `key  value` 打印 KV（`columns`/`rows` 字段在信封场景被过滤）。
- 其他：`String(payload ?? '')` 输出一行。

## 6. 退出码

入口 `bin/wpro.js` 按错误的 `code` 设置 `process.exitCode`（不立即 `process.exit`）：

| 退出码 | 条件 |
| --- | --- |
| `0` | 成功；`doctor` 全部就绪；帮助/版本/列表正常输出 |
| `1` | 其他错误（通用 `CLI_ERROR`、`CONSENT_REQUIRED`、`EMPTY_RESULT`、`COMMAND_FAILED`、`BROWSER_ERROR` 及各类浏览器/daemon 错误）；`doctor` 存在未就绪项 |
| `2` | `AUTH_REQUIRED`（登录态缺失） |
| `64` | `ARGUMENT_ERROR` 或 `USAGE_ERROR`（用法/参数错误） |

> 注意：`CONSENT_REQUIRED` 属于 `CliError`，当前走退出码 `1`；`doctor` 的退出码由自身设置，错误时不会进入 catch。

## 7. 适配器开发契约

### 7.1 加载规则（`src/discovery.js`）

- 内置目录：`WebCli_PRO/adapters/`（递归一层：`adapters/<site>/*.js`；跳过 `_` 与 `.` 开头的文件/目录）。
- 用户目录：`~/.webcli-pro/clis/`（同样规则）。
- 启动时对所有文件执行动态 `import()`；失败记录到 `loadErrors`，不会中止其他适配器加载；`WPRO_DEBUG=1` 时向 stderr 打印堆栈。
- 设置 `WPRO_NO_CACHE=1` 时模块 URL 追加 `?t=Date.now()` 绕过 ESM 缓存。
- 模块顶层需注册命令：调用 `cli({...})`。注册表按 `${site}/${name}` 与别名 `${site}/${alias}` 存入 `Map`。

### 7.2 `cli()` 选项

```js
import { cli, Strategy } from '../../src/registry.js';

export const command = cli({
  site: 'mysite',            // 必填，/^[a-zA-Z0-9_-]+$/
  name: 'search',            // 必填，/^[a-zA-Z0-9_-]+$/
  aliases: ['s'],            // 可选，字符串数组
  description: '...',        // 可选，默认 ''
  access: 'read',            // 'read' | 'write'，默认 'read'，其他值抛错
  example: 'wpro mysite search foo', // 可选
  domain: 'www.example.com', // 可选
  strategy: Strategy.COOKIE, // 可选；默认：browser===false ? 'public' : 'cookie'
  browser: true,             // 可选，默认 true（仅用于推导默认 strategy）
  navigateBefore: false,     // 可选，默认 false
  siteSession: 'persistent', // 可选：'persistent' | 'ephemeral'
  windowMode: 'foreground',  // 可选：'foreground' | 'background'
  timeoutSeconds: 120,       // 可选，覆盖该命令 navigate 请求的 daemon 超时秒数
  args: [ /* 参数定义 */ ],
  columns: [ /* 表格列定义，用于裸数组渲染 */ ],
  func: async (page, kwargs) => { /* 必填 */ },
});
```

`Strategy` 枚举（`Object.freeze`）：

| 值 | 含义 |
| --- | --- |
| `public` | 公开页面，无需登录（仍可经浏览器渲染） |
| `local` | 本地/离线 |
| `cookie` | 需要浏览器登录态 |
| `intercept` | 依赖网络请求拦截 |
| `ui` | 依赖页面 UI 交互 |

### 7.3 参数定义（`args[]`）

| 字段 | 说明 |
| --- | --- |
| `name` | 参数名（kwargs 键名） |
| `positional` | `true` 时按声明顺序映射位置参数 |
| `variadic` | 仅对位置参数有效：收集剩余全部位置参数为数组；`required` 且无输入时抛 `ARGUMENT_ERROR` |
| `required` | 必填；缺失抛 `ARGUMENT_ERROR`（含帮助文本） |
| `type` | `'int'`（截断取整）、`'number'`、`'bool'` / `'boolean'`、`'list'`（单值包成数组）；数字非法抛 `ARGUMENT_ERROR` |
| `default` | 默认值（位置参数或 flag 未提供时使用） |
| `choices` | 可选值列表（仅用于 `--help` 展示，`buildKwargs` 不校验） |
| `help` | 帮助说明 |
| `alias` / `short` | flag 别名数组，如 `['limit', 'l']` 均可映射到该参数 |

### 7.4 `buildKwargs` 解析顺序

1. 位置参数按 `args` 中 `positional: true` 的顺序消费；`variadic` 收集剩余。
2. 若位置参数仍有剩余：依次填入尚未赋值的非位置定义；仍有剩余则放入 `kwargs._` 数组。
3. flag 覆盖：按参数名或 `alias` / `short` 匹配并覆盖；未声明的 flag 只要不在保留集合中也会透传到 kwargs（便于扩展）。
   - 保留 flag（不透传）：`json`、`format`、`session`、`context`、`window`、`timeout`、`help`、`yes`、`debug`、`no-color`。
   - 匹配到的 `bool` 类型参数会把字符串 `true/1/yes/on` 转为 `true`。
4. 为未赋值的参数补 `default`（注意：默认值不做类型强转；定义时请直接给出正确类型）。
5. 类型强转：`int`/`number`、`bool`/`boolean`、`list`。

### 7.5 命令帮助显示内容

`wpro <site> <cmd> --help` 输出：描述、用法、别名、站点、访问级别（read/write）、策略与 `siteSession`、参数列表（位置/flag、类型、必填/默认值、可选值、说明）、示例、全局选项提示。

## 8. 输出约定

- **成功结果**：直接输出数据本身；`--json` 时总是 2 空格美化 JSON（`JSON.stringify(value, null, 2)`）加换行。
- **错误结果**：见 [errors.md](./errors.md#2-错误输出格式)。
- **颜色**：`color()` 仅在 `process.stdout.isTTY` 为真且 `NO_COLOR` 未设置且未传 `--no-color` 时输出 ANSI 转义；JSON、表格宽度计算不受颜色影响（颜色包裹在单元格文本内层宽度计算之前处理，表格列宽基于纯文本）。
- **表格**：`renderTable` 自动按显示宽度（CJK 字符按 2 列）截断并压缩超宽列，默认最大宽度 `max(60, 终端列数 - 2)`；换行替换为 ` ⏎ `。
- **进度/提示**：一般提示（如 `提示:`、`✓`）走 stdout；警告与错误走 stderr；`--json` 模式下应避免混合非 JSON 输出（多数路径已处理，但 `find` 无结果时文本模式额外向 stderr 打印警告）。

## 9. 常见调用示例

```bash
# 版本与诊断
wpro version --json
wpro doctor --json
wpro daemon start
wpro daemon logs --json

# 适配器列表与帮助
wpro list --json
wpro qqdocs --help
wpro qqdocs read --help

# 风险确认与限速
wpro consent list --json
wpro consent xiaohongshu --yes
wpro rate-limit status --json
wpro rate-limit reset xiaohongshu

# 通用浏览器
wpro --json browser open https://example.com
wpro browser state --max 50
wpro browser forms --json
wpro browser fill-form --field 用户名=alice --field 密码=secret --submit
wpro browser extract --full --json

# 多 Profile
wpro --context abcd1234 baidu search "hello" --limit 5

# 适配器命令
wpro baidu search "WebCli_PRO" --limit 5 --json
wpro qqdocs list recent --limit 20 --json
wpro xiaohongshu note 65f0a1b2c3d4e5f60718293a --comments 10 --json
```
