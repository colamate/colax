# 站点适配器命令参考

实现目录：`adapters/<site>/*.js`。所有适配器通过 `cli({...})` 注册，由 `wpro <site> <command> [args...]` 调用；`--json` 返回信封中的 `data` 字段（渲染规则见 [cli.md](./cli.md#适配器结果渲染规则renderadapterresult)）。

通用调用上下文：

- 会话名默认 `cmd.site`（可用 `--session` 覆盖），`surface: 'adapter'`。
- 适配器标签页位于扩展的 **`WebCLI Adapter`** 标签组/自有后台窗口；这些内置命令都声明 `siteSession: 'persistent'`，因此租约无空闲超时，便于扫码登录态保持。
- 默认窗口模式 `background`；唯一例外：`qqdocs read` 声明 `windowMode: 'foreground'`（canvas 文档读取需要焦点/剪贴板）。
- `--context <id>` 可路由到指定 Chrome Profile。
- 所有命令都通过真实浏览器页面加载/交互，依赖本机 Chrome 中对应站点的登录态（`baidu` 公开页面除外）。

内置命令总览（`wpro list --json` 可见 3 站点 / 11 条命令）：

| 站点 | 命令 | 别名 | 访问 | 策略 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `baidu` | `search` | `s` | read | public | 百度网页搜索 |
| `baidu` | `hot` | — | read | public | 百度实时热搜 |
| `qqdocs` | `status` | `whoami`, `login` | read | cookie | 检查腾讯文档登录态 |
| `qqdocs` | `open` | — | read | cookie | 打开文档并检测加载/标题 |
| `qqdocs` | `list` | `ls`, `docs` | read | cookie | 列出文档列表 |
| `qqdocs` | `read` | — | read | cookie | 读取文档正文 / 表格 |
| `qqdocs` | `create` | — | write | ui | 新建文档 |
| `qqdocs` | `append` | — | write | ui | 追加文本 |
| `qqdocs` | `search` | — | read | ui | 桌面端搜索文档 |
| `xiaohongshu` | `search` | `s` | read | cookie | 搜索笔记 |
| `xiaohongshu` | `note` | `detail`, `read` | read | cookie | 读取笔记详情 |

---

## 1. `baidu` — 百度

### 1.1 `wpro baidu search <query> [--limit <int>] [--page <int>]`

别名：`s`；域：`www.baidu.com`；策略：`public`（无需登录）。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `query` | 位置 | 是 | — | 搜索关键词（`trim` 为空时抛 `COMMAND_FAILED`） |
| `--limit` | int | 否 | `10` | 返回结果数，CLI 侧钳制到 `1..50` |
| `--page` | int | 否 | `1` | 结果页码（从 1 开始；最小 1） |

**行为**

1. 构造 URL：`https://www.baidu.com/s?wd=<encodeURIComponent(query)>&pn=<(page-1)*10>&rn=<min(50,max(limit,10))>&ie=utf-8`。
2. `page.goto(url, { settleMs: 900 })`，等待选择器 `#content_left .result, #content_left .c-container, #content_left h3`（最多 6000ms，失败忽略），再等 0.4s。
3. 页面内提取 `#content_left > div / .result / .c-container / div[class*="result"]` 中含 `h3`/`.t` 的可见块：
   - `title`：`h3` 文本（空白折叠）；
   - `url`：`h3 a[href]` 或块内第一个 `a[href]`；优先 `[mu]` / `[data-url]` 的 `http(s)` 地址，其次 `data-tools` JSON 里的 `url`；
   - `source`：`.c-showurl, cite, .site-name, [class*="source"], [class*="site"]` 文本；
   - `abstract`：移除 `h3/script/style/noscript` 后剩余文本，去除开头符号，最多 320 字符。
   - 按 `url + "||" + title` 去重。

**返回（`--json`）**

```json
[
  {
    "rank": 1,
    "title": "...",
    "url": "https://...",
    "source": "example.com",
    "abstract": "..."
  }
]
```

**错误**

| 场景 | 错误类 / code | hint |
| --- | --- | --- |
| 关键词为空 | `CommandExecutionError` / `COMMAND_FAILED` | — |
| 触发百度安全验证（标题/前 800 字符含 `百度安全验证`、`安全验证`、`请输入验证码`、`网络不给力`） | `CommandExecutionError` / `COMMAND_FAILED` | 稍后重试，或在浏览器中完成验证；可降低调用频率 |
| 未提取到任何结果 | `EmptyResultError` / `EMPTY_RESULT` | 可用 `wpro browser state` 查看页面，或加 `--limit` 重试 |

**示例**

```bash
wpro baidu search "WebCli_PRO" --limit 5 --json
wpro baidu s "天气预报" --page 2 --limit 10
```

### 1.2 `wpro baidu hot [--limit <int>]`

域：`top.baidu.com`；策略：`public`。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `--limit` | int | 否 | `30` | 返回条数，钳制到 `1..50` |

**行为**

1. 打开 `https://top.baidu.com/board?tab=realtime`（`settleMs: 1000`），等待 `[data-rank-body], [class*="category-wrap"], [class*="c-single-text-ellipsis"], a[href*="baidu.com/s?wd="]`（最多 7000ms），再等 0.4s。
2. 提取（三级回退）：
   - 新版结构：`[data-rank-body]` 条目，取标题 `[data-rank-title-text], [data-rank-title], [class*="title-text"], [class*="row-title"]`，热度 `[class*="count-num"], [data-rank-count]`（去除 `热搜指数`），摘要 `[data-rank-desc], [class*="desc_"]`（最多 160 字符），链接取所属行/分类块内 `a[href]` 或最近的 `a[href]`。
   - 旧版结构：`[class*="category-wrap"], [class*="hot-item"]` 中的标题/热度/摘要/链接。
   - 最终回退：直接从可见的 `a[href*="baidu.com/s?wd="]` / `a[href*="/s?wd="]` 提取，去掉文本开头的排名数字。
3. 按 `title` 去重（标题长度需 ≥ 2）。

**返回（`--json`）**

```json
[
  { "rank": 1, "title": "...", "hot": "1234567", "desc": "...", "url": "https://www.baidu.com/s?wd=..." }
]
```

**错误**

| 场景 | 错误类 / code | hint |
| --- | --- | --- |
| 安全验证页 | `CommandExecutionError` / `COMMAND_FAILED` | 稍后重试 |
| 未提取到热搜条目 | `EmptyResultError` / `EMPTY_RESULT` | 可用 `wpro browser state` 检查页面 |

**示例**

```bash
wpro baidu hot --limit 10
wpro baidu hot --limit 50 --json
```

---

## 2. `qqdocs` — 腾讯文档

共享模块：`adapters/qqdocs/_shared.js`（不注册命令，`_` 前缀会被发现逻辑跳过）。

### 2.1 共享约定

**文档目标解析 `parseDocTarget(input, defaultType='doc')`**

- 支持完整 URL、`docs.qq.com/...`（自动补 `https://`）、纯 ID（`[A-Za-z0-9_-]{8,}`）。
- URL 仅接受 `docs.qq.com` 或其子域，其它域名抛 `ArgumentError`（`ARGUMENT_ERROR`）；路径形如 `/<type>/<id>` 时从路径识别类型。
- 纯 ID 按 `defaultType` 拼成 `https://docs.qq.com/<type>/<id>`；`defaultType` 仅接受 `doc | sheet | slide | form | smartsheet | pdf | aio | board | mind | flowchart | folder`，否则回落 `doc`。
- 无法识别抛 `ArgumentError`：`无法识别的腾讯文档目标: ...`。

**最近文档记录**

`open` / `read` / `create` / `append` 成功后会写入 `~/.webcli-pro/qqdocs-last.json`：`{ url, doc_id, type, title, savedAt }`。`read` 省略 target 时读取该文件。

**登录检测 `detectLoginState(page)` / `assertLoggedIn(page)`**

- 登录墙判定：当前 URL 命中 `docs.qq.com/(login|account|passport)`、`account.qq.com`、`/login`、`/passport`；或页面中不存在已登录账号触发元素（`[class*="desktop-identity-account-trigger"]` / `[class*="desktop-identity-account-cell"]`，可见且文本不是 `登录/立即登录/Log in/Sign in/...`）且没有文档列表/编辑器，同时出现登录按钮或登录提示文案。
- 已登录：账号触发元素存在且显示真实账号名（任意中英文界面），或文档列表/编辑器存在。
- `assertLoggedIn` 在登录墙时抛 `AuthRequiredError`（退出码 2，`AUTH_REQUIRED`），hint 提示在浏览器中打开 `https://docs.qq.com/desktop/` 使用 QQ/微信扫码登录后重试。

**文档加载检测 `waitForDoc(page, { timeoutMs })`**

- 页面内每 250ms 检测，返回 `{ status, url, title }`：
  - `login`：跳到登录 URL / 出现登录网关 → 抛 `AuthRequiredError`（`AUTH_REQUIRED`）；
  - `denied`：正文出现 `文档不存在/已被删除/没有权限/链接已失效/...` 中英文提示 → 抛 `CommandExecutionError`（`COMMAND_FAILED`）；
  - `content`：出现编辑器/文档/列表/表格/幻灯片/表单/iframe 选择器，或可见账号触发元素，或登录列表项，或纯文本 > 350 字符；
  - `timeout`：超时仍有未知（命令自行决定是否再检测登录）。
- `getDocTitle(page)`：从多种标题输入框/标题容器取文本（≤ 200 字符），否则回退 `document.title` 去掉 `- 腾讯文档` 后缀。

**内容提取 `extractDocContent(page)`**

- 根节点选择优先级：`[contenteditable=true], .ql-editor, .ProseMirror, .melo-editor`（+2000 加成）→ 常见编辑器/内容容器（+500 加成）→ `main` / content-container / doc-container / workspace / article（文本 > 20）→ `body`。
- 克隆后移除 `script/style/noscript/template/svg/canvas/iframe`、`[class*="toolbar|menu-bar|header-bar|side-bar|sidebar"]`、`[aria-hidden=true]`、`[hidden]`。
- Markdown 转换：标题、段落、链接、图片、粗斜体、列表、`tr/table`（GFM 表格）、块容器；同时提取页面可见 `<table>`（最多 5 个，至少 2 行或存在多列行）为 `tables: [{ headers, rows }]`。
- 返回 `{ url, title, text, markdown, text_length, editable, tables, hasContentEditable }`；`editable` 为根节点是否 contenteditable。

**Canvas 文档剪贴板读取 `extractDocContentViaClipboard(page)`**

- 新版腾讯文档（`.melo-doc-view` / `.melo-page-container-view` / `canvas.melo-page-main-view` / `[class*="melo-page-canvas"]`）及电子表格（`.excel-container canvas` 且 URL 含 `/sheet/`）为 canvas 渲染，DOM 无可读文本。
- 流程：必要时切到前台（强制 `windowMode: 'foreground'`）→ 保存原剪贴板文本 → 聚焦编辑区/点击 canvas → 发送系统全选（`Meta+A` on macOS / `Ctrl+A` 其它）+ 复制 → 粘贴到临时隐藏 textarea 读取 → 恢复原剪贴板并移除临时节点。
- 电子表格为 TSV，解析后（支持引号包裹与单元格内换行）去掉尾部空单元格、补全列宽，转 GFM 表格：`tables = [{ headers, rows }]`。
- 返回 `{ url, title, text, markdown, text_length, editable: false, tables, hasContentEditable: true, via: 'clipboard', mode: 'doc' | 'sheet' }`。

**追加 `appendToEditable(page, text)`**

- 定位可见的 contenteditable/编辑器（按文本长度降序取最长者），聚焦并把选区折叠到末尾；优先 `insert-text`（CDP `Input.insertText`），失败回退 `document.execCommand('insertText', false, text)`。
- 返回 `{ method: 'insert-text' | 'execCommand', tag, cls, length }`；找不到可编辑区抛 `CommandExecutionError`。

**结果信封**

带列的命令返回 `{ data, columns, rows, title }`；`status/open/read/create/append/note` 返回 `{ data, text }`。`--json` 只输出 `data`。

---

### 2.2 `wpro qqdocs status`（别名 `whoami` / `login`）

只读，不抛登录错误，用于排查登录态。

**参数**：无。

**行为**：打开 `https://docs.qq.com/desktop/`（`settleMs: 1500`），等 1s，检测登录态并读取标题。

**返回（`--json`）**

```json
{
  "logged_in": true,
  "url": "https://docs.qq.com/desktop/",
  "title": "腾讯文档",
  "account": "显示的账号名",
  "login_wall": false
}
```

未登录时 `logged_in: false`、`login_wall: true`，并附带 `hint`：`在浏览器中打开 https://docs.qq.com/desktop/ 登录（QQ/微信扫码，中英文界面均可），登录后重试`。

文本输出：`✓ 腾讯文档：已登录` 或 `✗ 腾讯文档：未登录或登录态已失效`，附页面 URL 与 hint。

**错误**：参数错误 `ARGUMENT_ERROR`；页面求值失败时 `detectLoginState` 内部吞掉返回空对象（`logged_in: true` 需注意，仅正常页面可靠）。

---

### 2.3 `wpro qqdocs open <target> [--type <type>]`

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `target` | 位置 | 是 | — | 腾讯文档 URL 或文档 ID |
| `--type` | flag | 否 | `doc` | 纯 ID 时的文档类型，choices：`doc / sheet / slide / form / smartsheet / pdf` |

**行为**：解析目标 → `goto(url, { settleMs: 1000 })` → `waitForDoc(page, { timeoutMs: 12000 })`（超时再 `assertLoggedIn`）→ 从最终 URL 推导 `doc_id/type`，读取标题 → 写 `qqdocs-last.json`。

**返回（`--json`）**

```json
{
  "url": "https://docs.qq.com/doc/xxxxxxxx",
  "doc_id": "xxxxxxxx",
  "type": "doc",
  "title": "文档标题",
  "loaded": true,
  "status": "content"
}
```

- `loaded` 仅当 `status === 'content'` 为 `true`；`status` 可为 `content` / `timeout` / `unknown`。
- 文本输出：标题、URL、类型/文档 ID/加载状态三行。

**错误**

| 场景 | 错误类 / code |
| --- | --- |
| 目标非法 | `ArgumentError` / `ARGUMENT_ERROR` |
| 文档 URL 跳登录/出现登录墙 | `AuthRequiredError` / `AUTH_REQUIRED` |
| 文档不存在/无权限/已删除/链接失效 | `CommandExecutionError` / `COMMAND_FAILED` |
| 等待超时 | 若已登录不抛错，返回 `loaded: false, status: "timeout"`；若未登录抛 `AUTH_REQUIRED` |

---

### 2.4 `wpro qqdocs list [view] [--limit <int>]`（别名 `ls` / `docs`）

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `view` | 位置 | 否 | `recent` | `recent`（最近）\| `mydoc`（云盘）\| `cloud`（同 mydoc）\| `stared`（收藏）\| `starred` / `star`（同 stared）\| `trash`（回收站）\| `storage`（存储空间），或直接传 `http(s)://docs.qq.com/...` 桌面端 URL |
| `--limit` | int | 否 | `100` | 最多返回条数，钳制到 `1..500` |

**视图 URL 映射**：`recent → /desktop/`、`mydoc/cloud → /desktop/mydoc`、`stared/starred/star → /desktop/stared`、`trash → /desktop/trash`、`storage → /desktop/storage`。自定义 URL 仅接受 `docs.qq.com` 或其子域；未知视图抛 `ArgumentError`（hint 列出可选值）。

**行为**

1. `goto(url, { settleMs: 1200 })`，等待列表项 `li[class*="desktop-list-item"], [class*="desktop-list-view-inner"]`（8000ms），`assertLoggedIn`。
2. 最多轮询 24 次（每次 0.3s）等待首批真实行。
3. 页面内提取可见列表行（`li[class*="desktop-list-item"], [class*="desktop-list-item-pc"]`）：
   - 链接：`a.desktop-node-link[href]` / `a[href*="docs.qq.com/"]` / `a[href^="/doc/"]` / `a[href^="/sheet/"]`；无链接时读取 React fiber（`__reactFiber*` 向上 8 层 `memoizedProps.node`）的 `url`（`//` 开头补 `https:`）——用于虚拟列表滚动后卸载链接的行。
   - 标题：链接 `title` / 文本 / `.desktop-node-title`，回退 fiber `node.title`；仍需非空。
   - 类型：`/desktop/mydoc/folder/` 路径 → `folder`；否则根据 fiber `mimeType` 或 URL 路径识别 `doc/sheet/slide/form/smartsheet/pdf/aio/board/mind/flowchart`，无法识别为 `file`。
   - `doc_id`：URL 路径最后一段。
   - `owner`：`.desktop-list-column` 中类名含 `list-col-user` 的列文本，回退 fiber `node.owner.name/nickname`。
   - `location`、`modified`、`size`：类名含 `list-col-location` / `list-col-date` / `list-col-size` 的列文本。
   - `starred`：`.desktop-icon-star` 类名含 `active|starred|favorited|selected|yellow|on`（非字母后缀），或 fiber `node.isCollected === true`。
   - 以 `href + "||" + title` 去重。
4. 滚动虚拟列表：先置顶 `scrollTop=0`，再循环（最多 100 轮，每轮 0.45s）对可滚动容器（`.docs-scrollbars-view, [class*="desktop-list-view"], [class*="scroller"]` 中 `scrollHeight > clientHeight + 20` 者）向下滚动 `max(300, floor(clientHeight * 0.85))` 并提取；连续 4 轮无新增或触底 3 次无新增（每次额外等 0.9s 重试）即停止。

**返回（`--json`）**：数组，每项：

```json
{
  "rank": 1,
  "title": "周报",
  "type": "doc",
  "doc_id": "xxxxxxxx",
  "owner": "张三",
  "location": "我的文档",
  "modified": "2026-12-25 10:00",
  "size": "12KB",
  "starred": false,
  "url": "https://docs.qq.com/doc/xxxxxxxx"
}
```

文本输出：标题 `腾讯文档 · <视图名>（N 条）` + 表格列 `# / 名称 / 类型 / 所有者 / 位置 / 时间 / 大小`。

**错误**

| 场景 | 错误类 / code | hint |
| --- | --- | --- |
| 视图未知/URL 非法 | `ArgumentError` / `ARGUMENT_ERROR` | 可选值列表 |
| 未登录/登录墙 | `AuthRequiredError` / `AUTH_REQUIRED` | 登录后重试 |
| 未读取到任何行（列表空或 DOM 变化） | `EmptyResultError` / `EMPTY_RESULT` | 确认已登录且列表非空 |

---

### 2.5 `wpro qqdocs read [target] [--type <type>]`

声明 `windowMode: 'foreground'`。只读。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `target` | 位置 | 否 | 上次打开文档 | 腾讯文档 URL 或 ID；省略时读取 `~/.webcli-pro/qqdocs-last.json` |
| `--type` | flag | 否 | `doc` | 纯 ID 时的类型，choices：`doc / sheet / slide / form / smartsheet / pdf` |

**行为**

1. 解析目标（省略时读 last，若不存在抛 `ArgumentError`：`请提供腾讯文档 URL/ID，或先运行 wpro qqdocs open <url>`）。
2. `goto(url, { settleMs: 1000 })`，`waitForDoc`（12s；超时再 `assertLoggedIn`）。
3. 按最终 URL 等待：`/sheet/` → `.excel-container canvas`（≤5s）+ 0.6s；`/doc/` → `.melo-page-container-view, [contenteditable="true"]`（≤5s）+ 0.4s。
4. DOM 提取 `extractDocContent`；若 `isCanvasDoc`，尝试剪贴板读取；若内容为空等待 1.5s 再提取；若 canvas 且文本 < 120 且无表格，再尝试剪贴板；仍空则 `assertLoggedIn` 后抛 `EmptyResultError`（`EMPTY_RESULT`），hint 建议用 `wpro browser text/html` 排查。
5. 表格文档（最终类型 `sheet`）：若 `tables` 非空，`markdown` 用 `tablesToMarkdown` 重新生成（所有表格 GFM，补齐列宽、`|` 转义）；否则用 `content.text`。
6. 写回 `qqdocs-last.json`。

**返回（`--json`）**

```json
{
  "url": "https://docs.qq.com/doc/xxxxxxxx",
  "doc_id": "xxxxxxxx",
  "type": "doc",
  "title": "文档标题",
  "char_count": 1234,
  "markdown_chars": 1300,
  "editable": true,
  "tables": [],
  "text": "纯文本（空白折叠）",
  "markdown": "Markdown 内容"
}
```

文本输出：`# 标题` + 引用行（类型/字符数/可编辑/链接）+ 正文（优先 `markdown`，否则 `text`）。

**错误**：`ARGUMENT_ERROR`（无目标/非法目标）、`AUTH_REQUIRED`、`COMMAND_FAILED`（文档不存在/无权限）、`EMPTY_RESULT`（提取不到内容）。

---

### 2.6 `wpro qqdocs create [title] [--type <type>]`

**写操作**（会创建远端文档）；策略 `ui`。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `title` | 位置 | 否 | — | 新文档标题；自动重命名尽力而为 |
| `--type` | flag | 否 | `doc` | `doc / sheet / slide / form / smartsheet`（非法值回落 `doc`） |

**行为**

1. 打开 `https://docs.qq.com/desktop/`（`settleMs: 1500`），等 1.2s，`assertLoggedIn`。
2. 记录当前 URL 与所有标签页 URL，点击页面“新建 / New / Create”按钮（正则匹配短文本按钮）。
3. 在展开菜单中按类型匹配并点击菜单项：
   - `doc`：`Doc / 在线文档 / 智能文档 / 新建文档 / 文档 / Online Doc(ument) / Blank Doc(ument) / Document / Word / New Doc(ument)`；
   - `sheet`：`在线表格 / 表格 / Online Sheet / Spreadsheet / Excel / Sheet / New Sheet`；
   - `slide`：`在线幻灯片 / 幻灯片 / Online Slide / Presentation / PowerPoint / Slide / New Slide`；
   - `form`：`在线收集表 / 收集表 / 在线表单 / Online Form / Collection Form / Form / New Form`；
   - `smartsheet`：`智能表格 / SmartSheet / Smart Sheet / New SmartSheet / New Smart Sheet`。
   首次失败会再次点击“新建”后重试一次。
4. 等待新文档 URL 出现（正则 `docs.qq.com/(doc|sheet|slide|form|smartsheet)/<id 8+>`），最多 15 秒；若当前页未跳转，会扫描新打开的标签页并 `selectTab` 切换。
5. 等待 1.5s；若指定 `title`，尝试在标题输入框/`contenteditable` 标题框设置标题并触发 `input/change`（尽力而为），再等 0.8s 等待编辑器渲染。
6. 写 `qqdocs-last.json`。

**返回（`--json`）**

```json
{
  "url": "https://docs.qq.com/doc/xxxxxxxx",
  "doc_id": "xxxxxxxx",
  "type": "doc",
  "title": "周报草稿",
  "title_applied": true,
  "opened_via_menu": "在线文档"
}
```

- 指定了 `title` 但重命名失败时额外含 `title_error: "未找到标题编辑框，已创建但未重命名"`（或求值异常消息），`title` 回退为当前页面标题。
- 未指定 `title` 时 `title_applied: false`，`title` 为页面标题。

文本输出：`✓ 已新建腾讯文档`、URL、类型/ID、标题（重命名失败会注明）。

**错误**

| 场景 | 错误类 / code | hint |
| --- | --- | --- |
| 未登录 | `AuthRequiredError` / `AUTH_REQUIRED` | 登录后重试 |
| 未找到“新建”按钮或类型菜单项 | `CommandExecutionError` / `COMMAND_FAILED` | 页面结构可能更新；可手动新建后复制 URL 用 `read/append` 操作 |
| 点击后 15s 未跳转到新文档 | `CommandExecutionError` / `COMMAND_FAILED` | 可能触发登录/验证或 UI 变化；用 `wpro browser state` 查看 |

> 注意：`create` 的成功路径尚未在文档中标记为已实测（需在已登录账号上的测试文档验证）。

---

### 2.7 `wpro qqdocs append <target> <text...> [--type <type>]`

**写操作**；策略 `ui`。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `target` | 位置 | 是 | — | 腾讯文档 URL 或 ID |
| `text` | 位置（variadic） | 是 | — | 追加文本；多个位置参数以 `\n` 连接；trim 为空抛 `ARGUMENT_ERROR` |
| `--type` | flag | 否 | `doc` | 纯 ID 时的类型，choices：`doc / sheet / slide / form / smartsheet / pdf` |

**行为**

1. 解析目标，`goto(url, { settleMs: 1000 })`，`waitForDoc`（12s）。
2. DOM 提取当前内容（为空等 1.5s 再试）；检查可编辑性（`editable || hasContentEditable`），不可编辑时尝试读取页面文本判断是否只读/无权限，抛 `CommandExecutionError`（hint 确认编辑权限；电子表格/幻灯片暂不支持 append 文本）。
3. 追加文本 = `(beforeLen > 0 ? "\n" : "") + text`；通过 `appendToEditable` 插入到可编辑区末尾（`insert-text` 优先，回退 `execCommand('insertText')`），等待 0.8s。
4. 重新提取内容验证：`after.text` 或 `after.markdown` 空白折叠后包含追加文本尾部 12 个非空白字符，或 `afterLen > beforeLen`；未验证通过抛 `CommandExecutionError`（`COMMAND_FAILED`，提示检查权限）。
5. 写 `qqdocs-last.json`。

**返回（`--json`）**

```json
{
  "url": "https://docs.qq.com/doc/xxxxxxxx",
  "doc_id": "xxxxxxxx",
  "type": "doc",
  "title": "文档标题",
  "appended_chars": 20,
  "inserted_chars": 21,
  "text_length_before": 100,
  "text_length_after": 121,
  "verified": true,
  "method": "insert-text",
  "editable": { "tag": "div", "cls": "ql-editor" }
}
```

文本输出：`✓ 已向文档追加 N 个字符（method）`、标题、URL、内容长度变化。

**错误**：`ARGUMENT_ERROR`、`AUTH_REQUIRED`、`COMMAND_FAILED`（无法读取当前状态 / 只读无权限 / 插入后未检测到变化 / 插入失败）。

> 注意：`append` 的成功路径尚未标记为已实测。

---

### 2.8 `wpro qqdocs search <query> [--limit <int>]`

只读；策略 `ui`。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `query` | 位置 | 是 | — | 搜索关键词（trim 后为空抛 `ARGUMENT_ERROR`） |
| `--limit` | int | 否 | `20` | 返回结果数，钳制到 `1..100` |

**行为**

1. 打开 `https://docs.qq.com/desktop/`（`settleMs: 1500`），等 1.2s，`assertLoggedIn`。
2. 查找可见文本输入框（`input` 非 `hidden/checkbox/radio/file/submit/button`）：`placeholder`/`aria-label`/`className`/`id`/`name` 匹配 `搜索|search|查找`，或页面仅有一个可见输入框时选它。
3. 聚焦后先用扩展 `insert-text` 输入，校验 `document.activeElement.value` 包含 query；不满足则回退原生 value setter + `input/change`；随后 `pressKey('Enter')`（失败忽略）。
4. 等待 1.8s，提取文档链接（`a[href*="docs.qq.com/"], a[href^="/doc/"], a[href^="/sheet/"], a[href^="/slide/"], a[href^="/form/"]` 中主机匹配 `docs.qq.com/(doc|sheet|slide|form|smartsheet)/` 的可见链接，去重，标题 ≤ 200 字符），最多 `limit * 5` 条；为空时再等 1.5s 重试一次。
5. 组装结果 `{ rank, title, url, type }` 并截取前 `limit` 条。

**返回（`--json`）**

```json
[
  { "rank": 1, "title": "周报", "url": "https://docs.qq.com/doc/xxxxxxxx", "type": "doc" }
]
```

文本输出：标题 `腾讯文档搜索: <query>（N 条）` + 表格 `# / 标题 / 类型 / 链接`。

**错误**

| 场景 | 错误类 / code | hint |
| --- | --- | --- |
| 关键词为空 | `ArgumentError` / `ARGUMENT_ERROR` | — |
| 未登录 | `AuthRequiredError` / `AUTH_REQUIRED` | 登录后重试 |
| 未找到搜索输入框/无法聚焦 | `CommandExecutionError` / `COMMAND_FAILED` | DOM 可能变化；用 `wpro browser state` 定位搜索框 |
| 结果页显示无结果或提取不到链接 | `EmptyResultError` / `EMPTY_RESULT` | 视情况提示页面结构变化，可改用 `qqdocs read <url>` |

---

## 3. `xiaohongshu` — 小红书

> ⚠️ 小红书对自动化访问风控严格。适配器内置**风险确认**与**限速**，请使用小号并遵守限制。

### 3.1 共享安全机制

**风险确认（`src/consent.js`）**

- 每次 `search` / `note` 执行前调用 `ensureConsent('xiaohongshu')`：
  - 已确认（`~/.webcli-pro/consent.json` 中 `xiaohongshu.agreedAt` 存在）→ 直接通过；
  - 传入 `--yes` / `-y` 或环境变量 `WPRO_YES=1|true` → 自动记录确认并继续；
  - 否则：TTY 环境下在 stderr 打印风险声明并交互询问输入 `yes`；非交互环境直接抛 `CliError`，code `CONSENT_REQUIRED`（退出码 1，文本含声明与 `wpro consent xiaohongshu --yes` 提示）。
- 也可预先执行 `wpro consent xiaohongshu --yes` 或 `wpro consent grant xiaohongshu`。

**限速（`src/rate-limit.js`）**

- 默认配置：`minIntervalMs = 15000`（两次调用最小间隔 15s）、`dailyLimit = 30`（按 UTC 日期 `YYYY-MM-DD` 计数）。
- 可通过 `~/.webcli-pro/rate-limit-config.json` 覆盖：`{ "xiaohongshu": { "minIntervalMs": 30000, "dailyLimit": 20 } }`（`dailyLimit: 0` 或 `minIntervalMs: 0` 表示关闭对应限制）。
- 每次调用开始时 `checkRateLimit('xiaohongshu')`：超限返回 `{ allowed: false, message, retryAfterMs? }` → 适配器抛 `CommandExecutionError`（`COMMAND_FAILED`），hint 提示可调整限速配置或稍后重试；页面成功加载并出现内容/卡片后调用 `recordRequest('xiaohongshu')` 记录计数与时间（`search` 在提取出卡片数组后即计数，即使随后因无有效标题抛 `EMPTY_RESULT` 也已计入；登录墙、验证码、超时无卡片等提前失败不计）。
- 可用 `wpro rate-limit status` / `reset xiaohongshu` 查看或重置。

### 3.2 `wpro xiaohongshu search <query> [--limit <int>]`

别名：`s`；域：`www.xiaohongshu.com`；只读，`cookie`，`siteSession=persistent`。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `query` | 位置 | 是 | — | 搜索关键词（trim 后为空抛 `ARGUMENT_ERROR`） |
| `--limit` | int | 否 | `20` | 返回笔记数，必须是 `1..100` 的整数，否则抛 `ArgumentError`（`ARGUMENT_ERROR`） |

**行为**

1. 风险确认 + 限速检查 + 参数校验。
2. `goto(https://www.xiaohongshu.com/search_result?keyword=<encode>&source=web_search_result_notes)`（默认 `settleMs: 1200`）。
3. 页面内 MutationObserver 等待（最长 6s）直到出现笔记卡片（`section.note-item` 或包含 `/search_result/`、`/explore/` 链接的 `section`）、登录墙、或安全验证；结果：
   - `login_wall`：正文含 `登录后查看搜索结果|登录后查看更多|扫码登录|手机号登录` 或 URL 含 `/login`、`/website-login` → 抛 `AuthRequiredError`（`AUTH_REQUIRED`，hint 建议小号登录后重试）。
   - `captcha`：标题或正文前 500 字符含 `安全验证|验证码|操作频繁|访问受限|risk` → 抛 `CommandExecutionError`（`COMMAND_FAILED`）。
4. 先提取首屏卡片，若数量不足 `limit` 则滚动加载（最多 15 次滚动；滚动到底后监听 DOM 高度增长，每次最多等 2.5s；连续 2 轮卡片数不增长停止），再提取一轮并按 `url` 去重补足。
5. 每张卡片提取字段：
   - `title`：`.title, .note-title, a.title, .footer .title span` 文本；缺失时取详情链接内 `span` 文本；
   - `author`：`a.author .name, .author-name, .nick-name, .name`；回退 `a.author` 文本去除日期后缀；
   - `likes`：`.count, .like-count, .like-wrapper .count` 文本（默认 `"0"`）；
   - `url`：详情链接 `a.cover.mask` / `a[href*="/search_result/"]` / `a[href*="/explore/"]` / `a[href*="/note/"]` 的 `href` 转为绝对 URL；无 URL 的卡片跳过；
   - `author_url`：`a.author, a[href*="/user/profile/"]` 的绝对 URL；
   - `published_at`：从笔记 URL 中提取 24 位十六进制 ID，前 8 位按 Unix 秒（+8 小时时区）转换为 `YYYY-MM-DD`；不合理时为空字符串。
6. 过滤 `title` 为空的项，截取前 `limit` 条。`recordRequest` 在上一步拿到卡片数组后、过滤前调用。

**返回（`--json`）**

```json
[
  {
    "rank": 1,
    "title": "笔记标题",
    "author": "作者",
    "likes": "1.2万",
    "url": "https://www.xiaohongshu.com/explore/65f0a1b2c3d4e5f60718293a",
    "author_url": "https://www.xiaohongshu.com/user/profile/...",
    "published_at": "2026-12-24"
  }
]
```

文本输出：标题 `小红书搜索: <query>（N 条）` + 表格 `# / 标题 / 作者 / 点赞 / 发布日期 / 链接`。

**错误**

| 场景 | 错误类 / code | hint |
| --- | --- | --- |
| 未确认风险声明（非交互） | `CliError` / `CONSENT_REQUIRED`（退出码 1） | 打印声明与 `wpro consent xiaohongshu --yes` |
| 限速未通过 | `CommandExecutionError` / `COMMAND_FAILED` | 调整 `~/.webcli-pro/rate-limit-config.json` 或稍后重试 |
| `--limit` 非 1..100 整数 | `ArgumentError` / `ARGUMENT_ERROR` | — |
| 关键词为空 | `ArgumentError` / `ARGUMENT_ERROR` | — |
| 登录墙 / `/login` | `AuthRequiredError` / `AUTH_REQUIRED` | 浏览器打开 `https://www.xiaohongshu.com` 登录（建议小号） |
| 安全验证/访问受限 | `CommandExecutionError` / `COMMAND_FAILED` | 暂停自动化、稍后重试，必要时手动完成验证 |
| 等待超时且无卡片 | 若有登录/验证文案 → `AUTH_REQUIRED`；否则 `EmptyResultError` / `EMPTY_RESULT` | 页面结构变化或网络慢，查看页面后重试 |
| 有卡片但均无标题 | `EmptyResultError` / `EMPTY_RESULT` | DOM 可能更新 |
| 无任何笔记 | `EmptyResultError` / `EMPTY_RESULT` | 可能被风控降级或登录态失效 |

### 3.3 `wpro xiaohongshu note <url> [--comments <int>]`

别名：`detail`、`read`；域：`www.xiaohongshu.com`；只读，`cookie`，`siteSession=persistent`。

**参数**

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `url` | 位置 | 是 | — | 笔记 URL、含笔记 ID 的路径片段，或 24 位十六进制笔记 ID |
| `--comments` | int | 否 | `20` | 最多返回评论条数；实现为 `Math.max(0, Math.min(100, Number(x) || 20))`，即范围 `0..100`（但 `0` 会被 `|| 20` 回退为 `20`，最小实际生效值为 `1`） |

**URL 解析 `resolveNoteUrl`**

- `http(s)` URL：主机必须是 `xiaohongshu.com` 或其子域，否则 `ArgumentError`（不是小红书链接）；返回规范化 `href`。
- 或包含 `/(explore|search_result|note|discovery/item)/<24位十六进制>` 的片段，或纯 24 位十六进制 ID → 规范化为 `https://www.xiaohongshu.com/explore/<id>`。
- 其它输入抛 `ArgumentError`（无法识别的小红书笔记链接/ID）。

**行为**

1. 风险确认 + 限速检查 + URL 解析。
2. `goto(url, { settleMs: 1000 })`，等待（最长 6s）：出现内容选择器 `#detail-title, .note-content, #detail-desc, .note-detail-mask, .note-scroller, .media-container` → `content`；登录墙文案且无内容 → `login_wall` → `AuthRequiredError`；验证码/访问受限/笔记不可浏览 → `blocked` → `CommandExecutionError`。
3. 向下滚动 600px 等 0.6s 触发懒加载。
4. 提取字段：
   - `title`：`#detail-title, .note-content .title, .note-detail-mask .title, .note-content .note-title`；
   - `desc`（`data.desc`）：`#detail-desc .note-text, #detail-desc, .note-content .desc, .note-content .note-text, .note-text`；若 title/desc 均无，使用 `.note-detail-mask, #noteContainer, .note-container, .note-content` 的文本前 4000 字符作为 `fallbackText` → 填入 `desc`；
   - `author`：`.author-wrapper .username, .author-container .name, .author-wrapper .name, .author-container .username, .author-wrapper`；
   - `date`：`.bottom-container .date, .note-content .date, .note-detail-mask .date`；
   - `likes` / `collects` / `comments_count`：对应 `.like-wrapper .count` / `.collect-wrapper .count` / `.chat-wrapper .count` 等选择器；
   - `tags`：`#detail-desc a#hash-tag, .note-text a[href*="keyword="], .note-content a[href*="/search_result?keyword="]` 去重文本；
   - `images`：`.swiper-slide img, .media-container img, .note-slider img, .img-container img` 的 `currentSrc/src/data-src` 与 `meta[property=og:image]`，仅 `http(s)`，去重；
   - `video`：是否存在 `.player-container video` 或任意 `video`；
   - `comments`：`.comment-item .content, .parent-comment .content, .comment-item .note-text, .comments-container .list .content, .comment-item` 文本（长度 ≥ 2、去重、每条最多 500 字符、最多 30 条），再按 `--comments` 截取。
5. 若 title/desc 均空且等待结果为 timeout，再等 1.2s 重试提取；仍无内容：若页面含登录/验证提示且 timeout → `AuthRequiredError`，否则 `EmptyResultError`。
6. 记录请求；组装 `data` 与 `markdown`（`# 标题`、`> 作者 · 日期 · 点赞 · 收藏 · 评论`、链接、正文、标签、`## 评论（n/total）` 编号列表）。

**返回（`--json`）**

```json
{
  "url": "https://www.xiaohongshu.com/explore/65f0a1b2c3d4e5f60718293a",
  "note_id": "65f0a1b2c3d4e5f60718293a",
  "title": "笔记标题",
  "author": "作者",
  "date": "2026-12-24",
  "likes": "1.2万",
  "collects": "3000",
  "comments_count": "120",
  "desc": "正文内容",
  "tags": ["#咖啡", "#探店"],
  "images": ["https://..."],
  "video": false,
  "comments": ["评论1", "评论2"],
  "markdown": "# 笔记标题\n\n> 作者: ... ..."
}
```

文本输出：直接输出 `markdown`。

**错误**：同 `search`（`CONSENT_REQUIRED`、限速 `COMMAND_FAILED`、`ARGUMENT_ERROR`、`AUTH_REQUIRED`、`COMMAND_FAILED` 笔记被风控/删除/不可访问、`EMPTY_RESULT`）。

> 注意：小红书登录态下成功提取数据的路径尚未实测（未确认/未登录/参数错误路径已验证）。
