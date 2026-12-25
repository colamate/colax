# WebCli_PRO

WebCli_PRO 是一个**通用浏览器自动化 CLI / AI 工具层**：沿用「Chrome 扩展 + 本地 bridge daemon + CLI + 站点适配器」架构，零第三方 npm 依赖（Node.js 内置模块 + 自实现轻量 WebSocket 服务端），通过 Chrome DevTools Protocol 操控真实浏览器。

- 内置 3 个外部站点适配器：**百度**（搜索 / 热搜）、**腾讯文档**（打开 / 读取 / 新建 / 追加 / 搜索 / 登录检查）、**小红书**（搜索 / 笔记详情，内置风险确认 + 限速），后续逐步增加
- 无适配器时也可用 `wpro browser` 完成任意网页操控：**检查/填充/清空/提交表单**、点击、输入、下拉选择、勾选、上传文件、拖拽、内容提取（Markdown / 纯文本 / 表格 / 链接）、截图、Cookie、标签页、网络抓包等

## 架构

```
┌──────────────┐  HTTP 127.0.0.1:19825   ┌───────────────┐  WS /ext   ┌──────────────────┐  CDP  ┌────────────┐
│ wpro CLI     │ ──────────────────────▶ │ bridge daemon │ ─────────▶ │ Chrome 扩展 (MV3)│ ────▶ │ Chrome     │
│ 适配器/通用  │ ◀────────────────────── │ src/daemon.js │ ◀───────── │ extension/       │ ◀──── │ 真实浏览器 │
└──────────────┘   POST /command        └───────────────┘            └──────────────────┘       └────────────┘
```

- **CLI 不直接连 Chrome**，而是把动作发给本地 daemon；daemon 通过 WebSocket 把命令转发给扩展；扩展在会话租用的标签页中执行 `Runtime.evaluate` / `navigate` / `screenshot` / `cdp` 等操作。
- 协议与 WebCLI 浏览器桥接层兼容（默认端口同为 **19825**，命令头 `X-OpenCLI: 1`）。如果本机已有 WebCLI daemon 在运行，`wpro` 会直接复用它；如果 `wpro` 自动拉起自己的 daemon，已连接的兼容扩展也会自动重连。
- 用户数据隔离在 `~/.webcli-pro`（可用 `WEBCLI_PRO_HOME` 覆盖），不会读写 `~/.webcli`。

## 目录结构

```
WebCli_PRO/
├── bin/wpro.js               # CLI 入口（bin: wpro / webcli-pro）
├── src/
│   ├── config.js             # 路径、版本、全局 runtime 选项
│   ├── errors.js             # 错误类型与瞬时错误分类
│   ├── registry.js           # cli() / Strategy 适配器注册契约
│   ├── discovery.js          # 自动加载 adapters/<site>/*.js 与 ~/.webcli-pro/clis/*.js
│   ├── ws-server.js          # 极简 RFC6455 WebSocket 服务端（无 ws 依赖）
│   ├── daemon.js             # HTTP + WS bridge daemon
│   ├── bridge.js             # CLI → daemon 客户端，自动拉起 daemon
│   ├── page.js               # Page 高层 API（导航/交互/提取/截图/标签页…）
│   ├── scripts.js            # 注入页面执行的 DOM 工具库与动作脚本
│   ├── consent.js            # 敏感站点风险确认
│   ├── rate-limit.js         # 站点限速（小红书默认 15s 间隔 / 每日 30 次）
│   ├── format.js             # 终端表格 / JSON / 颜色输出
│   ├── router.js             # 命令解析、全局命令、适配器分发
│   └── commands/browser.js   # 通用 browser 动作实现与帮助
├── adapters/
│   ├── baidu/                # search.js  hot.js
│   ├── qqdocs/               # _shared.js  list/open/read/create/append/search/status
│   └── xiaohongshu/          # search.js  note.js
├── extension/                # 复制的 Chrome 桥接扩展（协议兼容，仅修改品牌文案）
├── skills/webcli-pro/        # 给 AI Agent 使用的 Skill 说明
├── package.json
├── NOTICE
└── README.md
```

## 安装

要求：**Node.js >= 20**、Chrome / Chromium。

```bash
cd WebCli_PRO
chmod +x bin/wpro.js
npm link            # 可选：全局安装 wpro 与 webcli-pro 命令
# 或者不安装，直接用 node bin/wpro.js ...
```

### 加载 Chrome 扩展

1. 打开 `chrome://extensions`，开启右上角「开发者模式」
2. 点击「加载已解压的扩展程序」，选择 `WebCli_PRO/extension` 目录
3. 确认 Chrome 处于已登录目标站点的 Profile（腾讯文档 / 小红书需要手动登录）

> 如果本机已经加载了原版 WebCLI 扩展，也可以直接使用：扩展只负责通用 CDP 桥接，协议与端口完全兼容。
> 多 Profile 同时连接时用 `--context <id>` 指定（`wpro daemon status` 可看到 contextId）。

### 首次检查

```bash
wpro doctor
wpro daemon status
wpro list
```

`wpro doctor` 会检查 Node 版本、daemon、扩展连接、适配器加载、用户数据目录与风险确认 / 限速状态。

## 快速上手

```bash
# 通用网页操控
wpro browser open https://example.com
wpro browser state
wpro browser extract --full

# 表单：查看 → 填充 → 提交 → 清空
wpro browser open https://httpbin.org/forms/post
wpro browser forms
wpro browser fill-form --field custname=张三 --field "Delivery instructions:"=hello --submit
wpro browser clear-form

# 百度
wpro baidu search "WebCli_PRO" --limit 5 --json
wpro baidu hot --limit 10

# 小红书（首次需确认风险声明）
wpro consent xiaohongshu --yes
wpro xiaohongshu search "咖啡" --limit 10 --json
wpro xiaohongshu note "https://www.xiaohongshu.com/explore/<24位ID>" --json

# 腾讯文档（需先在浏览器登录 docs.qq.com）
wpro qqdocs status
wpro qqdocs list recent --limit 20
wpro qqdocs create "周报草稿" --type doc
wpro qqdocs append "https://docs.qq.com/doc/<ID>" "第一行" "第二行"
wpro qqdocs read "https://docs.qq.com/doc/<ID>" --json
wpro qqdocs search "周报" --limit 10
```

## 全局选项与约定

| 选项 | 说明 |
| --- | --- |
| `--json`, `-j` | 机器可读 JSON 输出；出错时输出 `{ ok:false, error, code, hint? }` |
| `--session <name>` | 会话名。`browser` 默认 `default`；适配器默认使用站点名 |
| `--context <id>` | 指定浏览器 Profile（多 Profile 连接时） |
| `--window <mode>` | `foreground` / `background` 自动化窗口模式 |
| `--timeout <ms>` | 覆盖超时（如 `wait` 的等待时间；`browser wait` 也读取它） |
| `--yes`, `-y` | 跳过确认提示（包括首次风险声明） |
| `--debug` | 输出错误堆栈 / 调试信息 |
| `--no-color` | 关闭 ANSI 颜色 |
| `--help`, `-h` / `--version`, `-V` | 帮助 / 版本 |

**退出码**：`AUTH_REQUIRED` → `2`；`ARGUMENT_ERROR` / `USAGE_ERROR` → `64`；其他错误 → `1`；成功 → `0`。

**环境变量**：`WEBCLI_PRO_HOME`（用户数据目录，默认 `~/.webcli-pro`）、`WPRO_DAEMON_PORT` / `OPENCLI_DAEMON_PORT`（默认 `19825`）、`WPRO_YES=1`、`WPRO_DEBUG=1`、`WPRO_CONTEXT_ID`、`WPRO_WINDOW`、`NO_COLOR`、`WPRO_DAEMON_VERBOSE=1`（daemon 日志同步到 stderr）。

**用户数据文件**（`~/.webcli-pro/`）：`consent.json`、`rate-limit-state.json`、`rate-limit-config.json`、`config.json`、`qqdocs-last.json`、`daemon.log`、`daemon.pid`。

## 通用网页操控：`wpro browser`

```text
wpro browser [<session>] <action> [args...] [options]
```

- 默认 session 为 `default`；同一 session 复用同一个自动化标签页和窗口，不同 session 互不干扰。
- 可显式写 `wpro browser <session> <action> ...`，也可用 `--session <name>` / `--session=<name>`。
- 定位目标（target）支持：
  - `1` / `[1]` / `@1`：`state` / `forms` / `find` 分配的引用编号
  - `"登录"` / `text=登录`：按可见文本匹配
  - `css=#search` / `#search` / `input[name=q]`：CSS 选择器
  - `xpath=//button[...]`
  - `label=用户名` / `placeholder=请输入` / `name=q` / `aria=Search`

### 导航与状态

| 动作 | 示例 / 说明 |
| --- | --- |
| `open <url>` | `wpro browser open https://example.com`（仅允许 http/https） |
| `back` / `reload` | 后退 / 刷新 |
| `url` / `title` | 读取当前地址 / 标题 |
| `state [--max N]` | 页面交互元素快照，分配 `[N]` 引用，供后续 `click` / `fill` / `select` 使用 |
| `find <query> [--exact] [--limit N]` | 查找元素（文本 / CSS / label / placeholder / name / aria / 引用编号） |
| `frames` | 列出跨域 iframe（`eval` 的 `frameIndex` 对应其序号） |
| `eval <code>` / `eval --file <path>` | 在页面上下文执行 JS 表达式（支持 `await` / Promise） |

### 交互与表单 CRUD

| 动作 | 示例 / 说明 |
| --- | --- |
| `click <target> [--js]` | 点击；优先原生 CDP 鼠标事件，失败回退 JS click |
| `dblclick` / `hover` / `focus` | 双击 / 悬停 / 聚焦 |
| `fill <target> <value> [--blur]` | 设值并触发 `input`/`change`；支持 input / textarea / contenteditable / checkbox |
| `type <target> <text>` | 聚焦后原生输入（`Input.insertText`），失败回退设值 |
| `press <key>` | 按键：`Enter` / `Tab` / `Escape` / `Backspace` / `Delete` / `Arrow*` / `Home` / `End` / `PageUp` / `PageDown` / `Space`，支持 `Cmd/Ctrl/Alt/Shift+key` 组合 |
| `clear <target>` | 清空单个输入框 |
| `value <target>` | 读取输入值 |
| `select <target> <option>` | 选择下拉选项（value / 文本 / 模糊匹配） |
| `check <target>` / `uncheck <target>` | 勾选 / 取消勾选 checkbox、radio、role=checkbox/switch |
| `forms [index]` | **检查表单**：列出表单 action/method、字段引用、标签、name/id、占位符、当前值、必填/禁用/选项 |
| `fill-form --data '{...}' [--form N] [--submit]` | **批量填充**：按 name/id/label/placeholder/aria/CSS 选择器匹配字段 |
| `fill-form --field 字段=值 --field ... [--form N] [--submit]` | 可重复 `--field`（`--field k=v` 支持 `true/false`） |
| `fill-form --file data.json [--form N] [--submit]` | 从 JSON 文件读取字段映射 |
| `clear-form [--form N] [--all]` | **批量清空**：文本框置空、复选/单选框取消、下拉恢复默认项（默认第一个表单，`--all` 整页） |
| `submit [target] [--no-wait]` | **提交表单**：无 target 时提交第一个 form；有 target 时可点提交按钮 |
| `upload <target> <file...>` | 向 `<input type=file>` 上传本地文件（支持多文件） |
| `drag <from> <to>` | 拖拽（原生鼠标移动步骤 + HTML5 DragEvent 回退） |
| `scroll [down\|up\|top\|bottom] [amount]` | 滚动页面 |
| `wait selector\|text\|url\|fn <value> [--timeout ms]` | 等待条件满足；`wait time <秒>`；`wait download <pattern>` |

示例：

```bash
wpro browser open https://httpbin.org/forms/post
wpro browser forms
wpro browser fill-form --field custname=张三 --field custtel=13800000000 \
  --field custemail=test@example.com --field "Large"=true --field "Extra Cheese"=true \
  --field "Delivery instructions:"=hello --field "Preferred delivery time:"=12:30 --submit --json
wpro browser clear-form
wpro browser select 14 香蕉
wpro browser check 15
wpro browser type placeholder=搜索 "键盘输入"
wpro browser press Enter
```

### 内容读取与提取

| 动作 | 说明 |
| --- | --- |
| `extract [--selector S] [--full] [--start N] [--chunk N] [--format md\|text]` | 正文提取：默认 Markdown（标题/段落/列表/链接/图片/表格），分块返回 `next_start_char`；`--full` 一次返回全部；`--format text` 纯文本 |
| `text [selector] [--max N]` | 页面/元素可见文本 |
| `html [selector] [--max N]` | 元素 outerHTML |
| `table [selector] [--index N]` | 提取表格（表头 + 行），支持 `--json` |
| `links [selector] [--limit N]` | 提取 http/https 链接（文本 + 绝对 URL） |

### 其它动作

| 动作 | 说明 |
| --- | --- |
| `screenshot [file] [--full] [--format png\|jpeg] [--quality N]` | 截图并保存到文件；`--json` 且不传文件时返回 base64 |
| `cookies --url <url> \| --domain <domain>` | 读取指定范围 Cookie（必须指定范围） |
| `tabs list \| new [url] \| select <index> \| close [index]` | 标签页管理（bound 会话禁止 new/select/close） |
| `bind` / `close` | 绑定当前用户标签页 / 关闭会话拥有的标签页并释放租约 |
| `network start [pattern]` / `network read` | 抓包（扩展侧 CDP Network 捕获） |
| `dialog accept\|dismiss [text]` | 处理 JS alert/confirm/prompt（需在触发前调用，走 `Page.handleJavaScriptDialog`） |
| `cdp <Domain.method> [jsonParams]` | 调用扩展白名单内的 CDP 方法 |
| `daemon status\|start\|stop\|restart\|logs` | daemon 管理（也支持顶层 `wpro daemon ...`） |

## 站点适配器

适配器返回值约定：`{ data, text?, columns?, rows?, title? }`。`--json` 输出 `data`；文本模式优先输出 `text`，其次 `columns + rows` 表格。

### 百度（`baidu`）

公开页面，无需登录；默认站点会话复用，无需额外授权。

| 命令 | 参数 | 说明 |
| --- | --- | --- |
| `wpro baidu search <query>` | `--limit`（1-50，默认 10）、`--page`（默认 1） | 从搜索结果 DOM 提取标题、直链（优先 `mu` / `data-tools.url`）、来源、摘要；识别安全验证页 |
| `wpro baidu hot` | `--limit`（默认 20） | 百度实时热搜榜：标题、热度、摘要、链接 |

### 腾讯文档（`qqdocs`）

需要浏览器已登录 `docs.qq.com`（QQ / 微信扫码）；通过真实页面 DOM / UI 自动化操作，不调用非公开 API。`siteSession=persistent` 使自动化标签页在适配器会话中保持。

| 命令 | 访问 | 说明 |
| --- | --- | --- |
| `wpro qqdocs status`（别名 `whoami` / `login`） | read | 检查登录态（不抛错，输出 `logged_in`、当前账号 `account` 与提示） |
| `wpro qqdocs list [view]`（别名 `ls` / `docs`） | read | 列出文档：`recent`（最近文档，默认）/ `mydoc`（云盘）/ `stared`（收藏）/ `trash`（回收站）/ `storage`（存储空间），或直接传腾讯文档桌面端 URL / 文件夹 URL；自动滚动虚拟列表合并，返回标题、类型、doc_id、所有者、位置、修改时间、大小、是否收藏、链接 |
| `wpro qqdocs open <url\|id> [--type doc\|sheet\|slide\|form\|smartsheet\|pdf]` | read | 打开文档，等待加载，检测登录墙 / 无权限 / 不存在，读取标题并记录为「上次文档」 |
| `wpro qqdocs read [target] [--type ...]` | read | 读取文档：正文 / 纯文本、字符数、是否可编辑、表格（表格类文档输出 Markdown 表格）；省略 target 读取上次打开的文档。新版 canvas 渲染的在线文档与电子表格通过「全选→复制→读取剪贴板」提取，自动恢复原剪贴板 |
| `wpro qqdocs create [title] [--type doc\|sheet\|slide\|form\|smartsheet]` | write | 打开桌面端 `docs.qq.com/desktop/`，点击「新建 / New」→ 对应类型菜单项，等待跳转到新文档，并尽力自动重命名 |
| `wpro qqdocs append <target> <text...> [--type ...]` | write | 定位 `[contenteditable=true]` 或编辑器容器，光标置尾后通过原生 `Input.insertText` 追加文本（失败回退 `execCommand`），并校验内容长度 / 尾部文本变化；多个位置参数以换行连接 |
| `wpro qqdocs search <query> [--limit N]` | read | 在桌面端聚焦搜索框输入关键词并回车，从结果 DOM 提取文档标题 / 类型 / 链接 |

说明：
- 腾讯文档中英文界面均做了兼容（`新建/New`、`Doc/在线文档`、`Sheet/在线表格`、`Slide`、`Form`、`Smart Sheet` 等）；不同文档类型页面结构不同，UI 变化时可能需要更新 `adapters/qqdocs/` 中的选择器。
- 新版腾讯文档的在线文档（`/doc/`）与电子表格（`/sheet/`）正文绘制在 canvas 上，DOM 中没有可读文本；`read` 会自动把适配器窗口切到前台，通过 CDP 发送全选/复制命令并把剪贴板内容粘贴到临时 textarea 提取（表格会转成 TSV → Markdown 表格），结束后尽量恢复原剪贴板内容。读取期间自动化窗口会短暂出现在前台。
- `qqdocs list` 通过滚动虚拟列表合并去重；`recent` 默认展示最近文档（含与我共享），`mydoc` 为云盘（含文件夹）。
- `append` 目前面向在线文档（doc）；电子表格 / 幻灯片不支持直接追加文本，会给出明确错误提示。
- 若账号只有只读权限，`append` 会报 `COMMAND_FAILED` 并提示原因。

### 小红书（`xiaohongshu`）

需要浏览器登录 `www.xiaohongshu.com`，并对自动化访问有严格风控。**首次使用必须确认风险声明**（交互式输入 `yes`，或 `wpro consent xiaohongshu --yes`，或命令加 `--yes`），并且始终受内置限速约束。

| 命令 | 参数 | 说明 |
| --- | --- | --- |
| `wpro xiaohongshu search <query>`（别名 `s`） | `--limit`（1-100，默认 20） | 搜索笔记：先提取首屏，再滚动合并（最多 15 次滚动以凑够 limit），返回笔记标题、作者、互动数、链接、ID、推测发布日期、封面等；识别登录墙 / 验证码 / 空结果 |
| `wpro xiaohongshu note <url\|24位ID>`（别名 `detail` / `read`） | `--comments`（0-100，默认 20） | 打开笔记详情页，提取标题、正文/描述、作者、日期、点赞/收藏/评论数、标签、图片、是否视频、评论，并生成 Markdown；返回 `markdown` 字段 |

风险确认默认文案：

```
自动化访问小红书可能触发平台风控，导致：
  - 账号临时或永久封禁
  - IP 被限制访问
  - 搜索结果被降级或清空
WebCli_PRO 内置速率限制（默认：间隔 ≥15s，每日 ≤30 次），但不能完全消除风险。
请勿使用主力账号进行高频操作。
```

管理命令：

```bash
wpro consent list
wpro consent revoke xiaohongshu
wpro rate-limit status
wpro rate-limit reset xiaohongshu
wpro rate-limit check xiaohongshu
```

限速默认值：小红书 `minIntervalMs=15000`、`dailyLimit=30`；其他站点默认 `1000ms / 200 次`（目前仅小红书适配器强制执行限速调用）。可在 `~/.webcli-pro/rate-limit-config.json` 覆盖，例如：

```json
{
  "xiaohongshu": { "minIntervalMs": 20000, "dailyLimit": 20 }
}
```

## 自定义适配器

内置适配器位于 `adapters/<site>/*.js`；个人适配器放到 `~/.webcli-pro/clis/*.js`（以下划线 `_` 开头的文件会被跳过），启动时自动发现。

```js
// ~/.webcli-pro/clis/example.js
import { cli, Strategy } from '/绝对路径/WebCli_PRO/src/registry.js';
// 若通过 npm link 安装，也可用包名导入（视 Node 解析配置而定），内置目录里用相对路径即可

export const command = cli({
  site: 'example',
  name: 'search',
  access: 'read',              // 'read' | 'write'（write 会在 --help 中标注）
  description: '示例站点搜索',
  domain: 'www.example.com',
  strategy: Strategy.PUBLIC,   // PUBLIC | LOCAL | COOKIE | INTERCEPT | UI
  siteSession: 'persistent',   // 可选：适配器标签页保持
  const columns = [
    { key: 'title', label: '标题', max: 40 },
    { key: 'url', label: '链接', max: 60 },
  ];
  args: [
    { name: 'query', positional: true, required: true, help: '关键词' },
    { name: 'limit', type: 'int', default: 10, help: '结果数' },
  ],
  columns,
  example: 'wpro example search "hello" --json',
  func: async (page, kwargs) => {
    await page.goto(`https://www.example.com/search?q=${encodeURIComponent(kwargs.query)}`, { settleMs: 800 });
    const rows = await page.evaluate(`(() => Array.from(document.querySelectorAll('h3 a')).slice(0, ${kwargs.limit}).map(a => ({ title: a.innerText, url: a.href })))()`);
    return { data: rows, columns, rows, title: `搜索: ${kwargs.query}` };
  },
});
```

`page`（`src/page.js`）提供的高层 API：`goto / back / reload / evaluate / url / title / state / find / click / dblclick / hover / focus / fill / type / pressKey / clearForm / fillForm / submit / value / select / check / scroll / drag / upload / wait / extract / text / html / tables / links / forms / screenshot / cookies / tabs / newTab / selectTab / closeTab / frames / bind / closeWindow / cdp / dialog`。

`cli()` 返回的对象字段即注册契约：`site`、`name`（必填）、`access`、`description`、`strategy`、`domain`、`args`、`columns`、`func`（必填）、`aliases`、`siteSession`、`windowMode`、`timeoutSeconds`、`example`。

## 故障排查

1. **`wpro doctor` 显示 daemon 未运行**：运行 `wpro daemon start`；任意浏览器命令也会自动拉起 daemon。
2. **`扩展未连接`**：
   - 确认 `chrome://extensions` 已启用 WebCli_PRO（或原版 WebCLI）扩展并点击刷新；
   - 确认扩展与 CLI 使用同一端口（默认 19825）；修改端口请同时确保扩展侧兼容，或仅使用默认端口；
   - 查看 `wpro daemon logs`（或 `~/.webcli-pro/daemon.log`）。
3. **`Multiple browser profiles connected`**：用 `--context <id>` 指定；`wpro daemon status` 列出所有 contextId。
4. **`AUTH_REQUIRED`（退出码 2）**：在 Chrome 中手动登录对应站点（适配器标签页位于「WebCLI Adapter」标签组），登录后重试。腾讯文档 / 小红书适配器使用 `siteSession=persistent`，不需要每次重新登录。
5. **偶尔出现 `Navigation rejected` / `Inspected target navigated`**：页面跳转中的瞬时错误，`bridge.js` / `page.js` 会自动重试；若持续失败，重试命令或加 `--window foreground`。
6. **小红书 `CONSENT_REQUIRED`**：执行 `wpro consent xiaohongshu --yes`（或命令加 `--yes` / `WPRO_YES=1`）。`rate-limit` 拒绝时等待冷却秒数或 `wpro rate-limit reset xiaohongshu`。
7. **`Page not found / stale page identity`**：会话标签页被手动关闭或导航，重新执行 `wpro browser <session> open <url>` 或 `wpro browser <session> close` 后重开。
8. **想查看原始页面**：`wpro browser <session> state`、`text`、`html`、`eval "location.href"`；也可加 `--debug` 查看堆栈。

## 已验证内容与已知限制

- 本机已实测通过：`wpro --help/list/doctor/daemon status`；`browser` 的 `open / state / eval / extract / forms / fill-form / clear-form / submit / click / type / press / select / check / upload / drag / table / links / screenshot / cookies / tabs(new,list,select) / close / wait`；`baidu search` 与 `baidu hot --json`；登录态下的 `qqdocs status / list（recent,mydoc,stared,trash）/ open / read（在线文档正文 + 电子表格 Markdown）/ search`；`xiaohongshu` 的风险确认、登录墙 `AUTH_REQUIRED`、参数校验与限速状态。
- **尚未端到端实测**：`qqdocs create / append` 的成功写操作路径（避免在用户账号中创建测试文档）以及 `xiaohongshu search / note` 的登录后实际数据提取（本机 Chrome 未登录小红书）；需要登录后按上表命令实测，若站点 DOM 更新请调整对应适配器选择器。
- 百度结果中部分链接仍可能是 `baidu.com/link?url=...` 跳转链接，适配器已尽量优先取直链。
- 小红书搜索页存在登录墙与虚拟化列表，未登录时会直接返回 `AUTH_REQUIRED`；高频访问可能触发验证码/限流，请遵守限速并避免使用主力账号。
- 本项目为本地自动化工具，请遵守目标网站的服务条款与法律法规；因自动化访问产生的账号或平台风险由使用者自行承担。
