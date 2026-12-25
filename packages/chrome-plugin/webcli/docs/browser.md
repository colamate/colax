# 通用浏览器操控参考（`wpro browser`）

实现文件：`src/commands/browser.js`、`src/page.js`、`src/scripts.js`。

`wpro browser` 是面向任意站点的通用网页操控层，所有动作最终转为 daemon 命令（`exec` 页面内 JS 求值，以及 `navigate / tabs / cookies / screenshot / bind / set-file-input / insert-text / network-capture-* / wait-download / cdp / frames / close-window` 等扩展原生能力）。`browser` 还有别名 `b`。

---

## 1. 调用语法与会话

```bash
wpro [全局选项] browser [<session>] <action> [args...] [options]
```

- **动作识别**：`runBrowser` 将第一个位置参数与已知动作集合比对；若不是已知动作且未通过 `--session` 指定会话，则该参数被视为 `<session>`，第二个参数才是动作。
- **默认会话**：`default`。
- **复核（surface）**：固定为 `browser`；扩展侧使用独立容器窗口/标签组 **`WebCLI Browser`**（适配器为 `WebCLI Adapter`）。
- **默认窗口模式**：`foreground`（可用 `--window background` 覆盖）。`foreground` 会激活标签页并聚焦窗口；`background` 不抢焦点。
- **自动复用**：同一 `session` 复用同一个自动化标签页；会话空闲超时 `600000ms`（10 分钟），每次命令重置计时；`bind` 绑定的用户标签页无空闲超时，直到 `close` 或手动解绑/关闭。
- **Profile 路由**：`--context <id>` 或 `WPRO_CONTEXT_ID` 指定 `contextId`；多 Profile 同时连接且未指定时，daemon 返回 `profile_required`。
- **超时**：`--timeout <ms>` 仅被 `browser wait` 读取为条件/下载等待默认超时；其余命令的 daemon 请求超时固定为 120 秒（`page.goto` 可被适配器的 `timeoutSeconds` 覆盖）。
- **输出**：`--json` 时每个动作返回下方所列 JSON 对象；非 JSON 输出人类可读的 KV / 表格 / 文本。

### 动作列表

| 分类 | 动作 |
| --- | --- |
| 导航与状态 | `open`（别名 `goto` / `navigate`）、`back`、`reload`、`url`、`title`、`state`、`find`、`frames`、`eval` |
| 交互 | `click`、`dblclick`、`hover`、`focus`、`fill`、`type`、`press`、`clear`、`value`、`select`、`check`、`uncheck`、`submit`、`upload`（别名 `upload-file`）、`drag`、`scroll`、`wait` |
| 表单 CRUD | `forms`（别名 `form`）、`fill-form`、`clear-form`、`submit` |
| 内容提取 | `extract`（别名 `read`）、`text`、`html`、`table`（别名 `tables`）、`links` |
| 其它 | `screenshot`、`cookies`、`tabs`、`bind`、`close`、`network`、`dialog`、`cdp` |

> `browser --help` / `browser help` / 无动作时输出完整帮助文本。`daemon status|start|stop` 虽列在 `BROWSER_HELP` 中，实际由顶层命令 `wpro daemon ...` 处理。

---

## 2. 元素定位语法（`target` / `query`）

所有交互动作共享 `matchElements(target, exact)`（`src/scripts.js`），按以下顺序匹配，仅返回**可见**元素（宽高 > 0、非 `display:none` / `visibility:hidden|collapse`、`opacity !== 0`）：

| 形式 | 说明 |
| --- | --- |
| `1` / `[1]` / `@1` | 引用编号：匹配 `[data-wpro-ref="1"]`。编号由最近一次 `state` / `find` / `forms` 分配（这些动作会先清除页面旧的 `data-wpro-ref`）。 |
| `css=<选择器>` | CSS 选择器，返回全部可见匹配。 |
| `xpath=<表达式>` | XPath（`ORDERED_NODE_SNAPSHOT_TYPE`），返回全部可见匹配。 |
| `text=<文本>` | 可见元素文本（含自身 `innerText`、关联 label、placeholder、title 等拼成的文本）包含该文本；优先可交互元素且文本更短者，去重祖先包含，最多 30 个。 |
| `label=<值>` | 控件（`input/textarea/select/button/[contenteditable=true]/[role=button]/[role=checkbox]`）的关联 label 文本（`aria-label`、`label[for]`、祖先 `label`、`placeholder`、`title` 合并）。`--exact` 时完全相等，否则包含。 |
| `placeholder=<值>` | 同上，按 `placeholder` 属性匹配。 |
| `name=<值>` | 按 `name` 属性或 `id` 匹配。 |
| `aria=<值>` | 按 `aria-label` 匹配。 |
| 其它字符串 | ① 先尝试作为 CSS 选择器，有可见匹配则返回；② 再按可交互元素文本包含匹配（`--exact` 为完全相等），按文本长度升序最多 30 个；③ 最后在任意可见元素中按文本包含匹配，取最短 10 个。 |

约定：

- 命中多个时，交互动作使用**第一个**匹配，并在返回中给出 `matches_n`（总匹配数）。
- 若 `target` 为空（`null`/`undefined`/`''`），`resolveOne` 回落为 `document.activeElement`（非 `body` 时）。
- `click` / `dblclick` / `drag` 定位时会拒绝 `disabled` 或 `aria-disabled="true"` 的元素。
- 文字匹配比较时大小写不敏感、空白折叠（`norm`）。

`state` / `find` / `forms` 返回的元素描述对象（`describe`）字段：

| 字段 | 说明 |
| --- | --- |
| `ref` | 分配的引用编号（字符串，如 `"1"`；`state.elements` 中来自属性，未分配时省略） |
| `tag` | 小写标签名 |
| `role` | `role` 属性（可选） |
| `type` | `type` 属性（可选） |
| `text` | 可见文本或 input 的 label 文本，最多 160 字符 |
| `name` / `id` | 属性（可选） |
| `placeholder` / `ariaLabel` | 属性（可选） |
| `href` | `a` 标签的绝对 URL，最多 300 字符（可选） |
| `value` | 输入值，最多 160 字符；`input[type=password]` 有值时返回 `***`（可选） |
| `checked` | checkbox/radio 的 `checked`，或 `aria-checked="true"`（可选） |
| `disabled` | 禁用时为 `true`（可选） |
| `rect` | `[left, top, width, height]`（四舍五入） |

---

## 3. 导航与状态

### 3.1 `open <url>`（别名 `goto` / `navigate`）

```bash
wpro browser open https://example.com [--settle <ms>] [--no-wait]
```

- **URL 限制**：仅允许 `http://` / `https://`，否则抛 `BrowserCommandError`，code `INVALID_URL`。
- **导航**：扩展 `navigate` 调用 `chrome.tabs.update` 并等待标签页加载完成；若当前标签页已是目标 URL 且状态 `complete`，立即返回；扩展侧导航等待上限 15 秒（超时返回 `timedOut: true`）。
- **页面跟踪**：扩展返回 `page`（CDP targetId），`Page._page` 记住它并在后续命令透传；若 exec 报 stale page identity 则清除 `page` 并重试一次 navigate。
- **加载稳定**：
  - 默认 `--settle 1200`：导航后注入 `STEALTH_JS`（`navigator.webdriver → undefined`，标记 `window.__wproStealth`）。
  - 再执行 `settleScript(settleMs, min(350, settleMs))`：MutationObserver 静默检测，`readyState === 'complete'` 且 DOM 静默达到 quietMs 或总时长达到 settleMs 即返回；导航切换异常时等待 450ms 重试一次 settle。
  - `--no-wait`（`wait:false`）跳过 stealth 与 settle，直接返回导航结果。
- **返回（JSON）**：`{ url, title, page, timedOut?, ...navigateData }`（`url`/`title` 优先取导航后页面值，失败时回退到导航数据）。
- **文本输出**：`URL` / `Title` KV。

### 3.2 `back` / `reload`

- `back`：`history.back(); true` → 等待 500ms → settle 1200/300。
- `reload`：`location.reload()`（忽略执行异常）→ 等待 500ms → settle。
- **返回**：`{ url }`。

### 3.3 `url` / `title`

- 通过页面内 `location.href` / `document.title` 求值。
- **返回**：`{ url }` / `{ title }`；文本模式直接打印值。

### 3.4 `state [--max N]`

```bash
wpro browser state [--max 120]
```

- 扫描可见交互元素：`a[href], button, input, select, textarea, [contenteditable="true"], [role=button|link|menuitem|tab|checkbox|radio|switch|option|combobox|textbox|searchbox|listbox|slider|spinbutton|treeitem], [onclick]`（跳过 `input[type=hidden]`）。
- 清除旧引用后，为前 `max` 个元素分配 `data-wpro-ref = 1..N`。
- **返回**：

```json
{
  "url": "https://example.com/",
  "title": "Example",
  "readyState": "complete",
  "viewport": { "width": 1280, "height": 800 },
  "scrollY": 0,
  "scrollHeight": 2400,
  "total_matched": 15,
  "count": 12,
  "elements": [
    { "ref": "1", "tag": "a", "text": "More information...", "href": "https://example.com/more", "rect": [10, 20, 120, 24] }
  ]
}
```

- `--max` 默认 `120`（`numFlag` 非数字回退默认值）。

### 3.5 `find <query> [--exact] [--limit N]`

- 清除旧引用，按 §2 匹配并将结果（最多 `--limit`，默认 `20`）重新编号 `ref: 1..n`。
- **返回**：`{ query, matches_n, entries: [ { ref, ...describe } ] }`。
- **无匹配**：文本模式先向 stderr 打印 `未找到匹配: <query>`，随后抛 `BrowserCommandError`，code `TARGET_NOT_FOUND`（退出码 1）。

### 3.6 `frames`

- 扩展调用 `Page.getFrameTree`，递归跳过与顶层同源的子帧（同源可直接在主世界访问），返回**跨域 frame** 列表。
- **返回**：`{ action: 'frames', count, frames: [ { index, frameId, url, name } ] }`。

### 3.7 `eval <code>` / `eval --file <path>`

- 在页面上下文以 `Runtime.evaluate`（`returnByValue: true, awaitPromise: true`）执行表达式；支持 `await` / `Promise`。
- 参数：多个位置参数以空格拼接为 JS 代码；`--file` 读取本地文件（相对当前目录）覆盖代码。
- 遇到导航类瞬时错误（`Inspected target navigated` / `Target closed` / `Execution context was destroyed` / `Navigation rejected`）时等待 500ms 自动重试一次。
- **返回**：`{ result }`。文本模式：字符串直接输出，否则 `JSON.stringify(result, null, 2)`。
- 具体页面内 CDP 异常会作为错误返回（`BrowserCommandError`，无 errorCode）。

---

## 4. 交互动作

> 下表「返回」均指 `--json` 时除显式说明外的字段；文本模式输出相应 `✓` 行。

### 4.1 `click <target> [--js] [--exact]`

- 先定位并 `scrollIntoView({block:'center',inline:'center'})`，取视口中心坐标。
- 默认通过 CDP `Input.dispatchMouseEvent` 发送 `mouseMoved` → `mousePressed(left)` → `mouseReleased(left)`；任一步失败回退页面内 `el.click()` / 鼠标事件模拟。
- `--js` 强制走 JS 点击。`--exact` 作用于文本/label 等匹配。
- **返回**：`{ ok: true, action: "click", clicked: true, target, matches_n, method: "native" | "js" }`。
- **错误**：未找到 `TARGET_NOT_FOUND`；禁用元素或 JS 点击失败 `CLICK_FAILED`。

### 4.2 `dblclick <target> [--exact]`

- 原生双击（`clickCount` 1 后 2）；失败回退 JS 单击。
- **返回**：`{ ok: true, action: "dblclick", dblclicked: true, target, matches_n, method }`。

### 4.3 `hover <target>`

- 页面内派发 `mouseover` / `mouseenter` / `mousemove` 事件，并尝试 CDP `Input.dispatchMouseEvent(mouseMoved)`（失败忽略）。
- **返回**：`{ ok: true, action: "hover", hovered: true, target, matches_n }`。

### 4.4 `focus <target>`

- `scrollIntoView` + `el.focus()`。
- **返回**：`{ ok: true, action: "focus", focused: boolean, target }`。

### 4.5 `fill <target> <value...> [--exact] [--blur]`

- `<value...>` 多个位置参数以空格拼接。
- `input` / `textarea`：使用原型上的原生 value setter 赋值并派发 `input`、`change` 事件。
- `contenteditable`：聚焦、写 `textContent`、派发 `InputEvent('input', {inputType:'insertText', data})`（失败回退普通 `input` 事件）。
- **复选/单选**：目标为 `checkbox` / `radio` / `aria-checked` / `role=checkbox|switch` 时，把 value 解析为布尔（`true` / `'true'` / `'1'` / `'yes'` / `'on'` / `'checked'` 为真）；当前状态不同时点击切换。返回 `{ ok: true, filled: true, verified, changed, target, actual: boolean }`（**无** `matches_n`）。
- **`<select>`**：直接报错 `Element is a <select>; use the "select" command instead`（code `FILL_FAILED`）。
- 其它不可填元素：`Target is not fillable`（`FILL_FAILED`）。
- **返回（文本类）**：`{ ok: true, action: "fill", ok:true, filled: true, verified: boolean, target, actual: "截断至300字符", matches_n }`；`verified` 为严格字符串相等；`--blur` 在读取前触发 `blur`。

### 4.6 `type <target> <text...> [--exact] [--clear=false]`

- 先滚动 + 聚焦；默认清空（`clear: flags.clear !== false`；由于 `--clear` 是布尔 flag，只有 `--clear=false` 才会关闭清空）。`input/textarea` 清空用 `select()` + 原生 setter 置空；`contenteditable` 置空 `textContent` 并派发 `deleteContentBackward` `InputEvent`。
- 主路径：扩展 `insert-text`（CDP `Input.insertText`），等待 80ms 后读取值校验**包含** typed 文本。
- 回退：JS `setNativeValue`（`looseCompare: true`，空白折叠后比较）。
- **返回**：`{ ok: true, action: "type", typed: true, target, text: "前500字符", actual: "前500字符", method: "insert-text" | "setValue" }`。
- **错误**：`TYPE_FAILED`（未找到/不可输入）。

### 4.7 `press <key>`

- 语法：`[Modifier+...]Key`，如 `Enter`、`Tab`、`Escape`（别名 `Esc`）、`Backspace`、`Delete`、`ArrowUp/Down/Left/Right`（别名 `Up/Down/Left/Right`）、`Home`、`End`、`PageUp`、`PageDown`、`Space`、`' '`，或单个字符。
- 修饰键（大小写不敏感）：`Alt`/`Option` → 1，`Ctrl`/`Control` → 2，`Meta`/`Cmd`/`Command` → 4，`Shift` → 8。
- 无名键按 `key=rawKey`、`code=rawKey`、虚拟键码 0 处理；无修饰键且定义了文本的键走 `keyDown`（带 `text`/`unmodifiedText`）+ `keyUp`，其余走 `rawKeyDown` + `keyUp`。
- **返回**：`{ ok: true, action: "press", pressed: "<原始 key 字符串>" }`。

### 4.8 `clear <target>`

- 等价 `fill <target> ""`（不清空 `<select>`，不支持复选框置 false 时按 `fill` 语义传空字符串 → false）。
- **返回**：`{ ok: true, action: "clear", ...fillResult }`（`actual` 为空字符串或 `false`）。

### 4.9 `value <target>`

- `input/textarea/select` 返回 `el.value`；其它返回 `innerText || textContent`。
- **返回**：`{ value: "..." }`；文本模式直接打印值。
- **错误**：未找到/读取失败 `READ_VALUE_FAILED`。

### 4.10 `select <target> <option...>`

- 目标可为 `<select>` 本身或其内部元素（自动 `closest('select')`）。
- 匹配顺序：`option.value === option` → 文本规范化后完全相等 → 文本或 value 大小写不敏感包含。
- 设置 `el.value` 并派发 `input`、`change`。
- **返回**：`{ ok: true, action: "select", selected: true, value, text, target }`。
- **错误**：非 select 或选项不存在 `SELECT_FAILED`（脚本内部错误对象含前 40 个 `options`，CLI 仅输出 message）。

### 4.11 `check <target>` / `uncheck <target>`

- 支持原生 `checkbox` / `radio`，及 `aria-checked` / `aria-pressed` 元素。
- 仅当当前状态与期望不同时调用 JS 点击；无 `--exact` 参数。
- **返回**：`{ ok: true, action: "check" | "uncheck", checked: boolean, changed: boolean, verified: boolean, target }`。
- **错误**：`CHECK_FAILED`。

### 4.12 `submit [target] [--settle <ms>] [--no-wait]`

- 指定 `target` 时定位该元素：
  - `<form>`：优先 `requestSubmit()`，失败回退 `form.submit()`；
  - `button`（`type` 为空或 `submit` 且有 `form`）：JS 点击，`method = "click-submit-button"`；
  - 其它：JS 点击，`method = "click"`。
- 未指定 `target` 时：第一个可见 `<form>`（`requestSubmit`/`submit`）→ 否则第一个可见 `button[type=submit], input[type=submit], button:not([type])` → 否则查找文本含 `提交|保存|确定|确认|搜索|查询|登录|注册|send|submit|save|search` 的按钮。
- 默认再等待加载稳定（`--settle`，默认 `800`，`--no-wait` 跳过），并读取提交后 `url`/`title`。
- **返回**：`{ ok: true, action: "submit", submitted: true, method, target, after: { url, title } }`。
- **错误**：未找到可提交对象 `SUBMIT_FAILED`。

### 4.13 `upload <target> <file...>`（别名 `upload-file`）

- 本地文件路径 `path.resolve` 为绝对路径并校验存在，缺失抛 `FILE_NOT_FOUND`。
- 给目标打临时属性 `data-wpro-upload="<token>"`，调用扩展 `set-file-input`（CDP `DOM.getDocument` + `DOM.querySelector` + `DOM.setFileInputFiles`），完成后移除属性。
- **返回**：`{ ok: true, action: "upload", uploaded: true, files: ["/abs/..."], count, target }`。
- **错误**：未找到控件 `UPLOAD_TARGET_NOT_FOUND`。

### 4.14 `drag <from> <to> [--exact]`

- 分别定位起点/终点中心坐标。
- 原生路径：CDP `mouseMoved` → `mousePressed` → 12 步（默认 `steps=12`，最小 5，每步间隔 25ms）`mouseMoved` → `mouseReleased`，等待 120ms。
- 回退路径：在页面内用 `elementFromPoint` 取起止元素，构造 `DataTransfer` 并依次派发 `dragstart / drag / dragenter / dragover / drop / dragend`，`method = "js"`。
- **返回**：`{ ok: true, action: "drag", dragged: true, from: { target, center }, to: { target, center }, method: "native" | "js" }`。
- **错误**：起止任一侧未找到 `DRAG_TARGET_NOT_FOUND`；JS 回退失败 `DRAG_FAILED`。

### 4.15 `scroll [direction] [amount]`

- 方向：`down`（默认）、`up`、`top`、`bottom`、`left`、`right`；`amount` 默认 `500`。
- 页面内 `window.scrollTo/scrollBy` 后等待 250ms。
- **返回**：`{ ok: true, scrollY, scrollHeight, innerHeight }`。

### 4.16 `wait <kind> [value] [--timeout <ms>]`

| kind | 参数 | 行为 | 超时 / 默认 |
| --- | --- | --- | --- |
| `selector` | CSS 选择器 | 轮询（200ms）直到元素存在且可见 | `--timeout`，默认 `10000` |
| `text` | 文本 | 轮询直到 `document.body.innerText` 包含该文本（大小写不敏感） | 同上 |
| `url` | 子串或 `/pattern/flags` | 子串包含，或解析为 `{pattern, flags}` 后 `new RegExp(...).test(location.href)` | 同上 |
| `fn` | JS 表达式 | 页面内 `eval(String(value))` 为真 | 同上 |
| `time` | 秒（可为小数） | 本地 `sleep(seconds*1000)` | 无超时 |
| `ms` | 毫秒 | 换算为秒后 sleep | 无超时 |
| `download` | 可选 pattern | 扩展 `wait-download` 等待下载完成/中断 | `--timeout`，CLI 默认 `10000` |

- 额外兼容：未给 kind 时可用 `--selector <S>` 或 `--text <T>` 作为条件；仍缺参数抛 `ARGUMENT_ERROR`。
- 条件型返回：匹配 `{ ok: true, ...{ ok:true, matched:true, url } }`；超时在页面内返回 `matched:false, timeout:true` 后，CLI 抛 `BrowserCommandError`，code `WAIT_TIMEOUT`。
- `time` 返回 `{ ok: true, waited: true, ms }`。
- `download` 返回扩展 `downloadResult`：`{ ok: true, downloaded, id?, filename?, url?, finalUrl?, mime?, totalBytes?, state, danger?, error?, elapsedMs }`；超时不会抛错，而是 `downloaded:false, state:"interrupted", error:"No download matched \"...\" within <ms>ms"`。
- `wait` 缺失所有条件时 `Page.wait` 抛 `WAIT_ARG_REQUIRED`。

---

## 5. 表单 CRUD

### 5.1 `forms [index]`（别名 `form`，或 `--form N`）

- 无参或 `index` 省略：列出全部表单；`<index>` 为 1-based 表单序号，仅返回该表单字段。
- 表单集合：所有可见或文本非空的 `<form>`。
- 字段集合：每个表单内可见的 `input, select, textarea, button, [contenteditable="true"], [role=checkbox], [role=switch]`（跳过 `input[type=hidden]`），按出现顺序分配全局递增引用 `ref`。
- 未归属任何 `<form>` 的可见 `input/select/textarea/[contenteditable=true]/[role=checkbox|switch]` 收集到 `loose_fields`（最多 100 个；指定 `index` 时不输出松散字段）。
- **字段对象**：

```json
{
  "ref": "1",
  "tag": "input",
  "type": "text",
  "name": "username",
  "id": "user",
  "label": "用户名",
  "placeholder": "请输入用户名",
  "value": "",
  "checked": undefined,
  "disabled": undefined,
  "required": true,
  "options": [ { "value": "cn", "text": "中国", "selected": true } ]
}
```

  - `password` 输入框的 `value` 在描述中为 `***`（有值时）。
  - `select` 额外有 `options[]`；`checkbox/radio` 的 `checked` 为布尔且无 `value`。

- **返回**：

```json
{
  "url": "...",
  "title": "...",
  "form_count": 1,
  "forms": [
    {
      "index": 1,
      "id": "login-form",
      "name": "login",
      "action": "/login",
      "method": "post",
      "fields": [ /* 字段对象 */ ]
    }
  ],
  "loose_fields": []
}
```

### 5.2 `fill-form`

```bash
wpro browser fill-form --data '{"用户名":"alice"}' [--form N] [--submit] [--no-wait] [--settle ms]
wpro browser fill-form --field 用户名=alice --field 记住=true [--form N] [--submit]
wpro browser fill-form --file data.json [--form N] [--submit]
```

- **数据来源合并顺序**：`--file`（JSON 对象）→ `--data`（JSON 对象字符串）→ 重复的 `--field key=value`（取第一个 `=` 分割；值恰为 `true`/`false` 时转布尔）。非法 JSON 或 `--field` 不含 `=` 抛 `ARGUMENT_ERROR`。
- **作用域**：`--form N` 指定第 N 个可见/非空 `<form>`（1-based）；省略时在整个 `document` 内匹配（含表单内外字段）。指定表单不存在时 `FILL_FORM_FAILED`，message 含 `Form index N not found (form_count=...)`。
- **字段匹配顺序**（对每个 key）：
  1. 以 `css=` 开头 → 去掉前缀作为 CSS 选择器；或 key 以 `#` / `.` / `[` 开头或包含 `>` → 直接作为 CSS 选择器；必须可见。
  2. 对作用域内可见字段，把 `name`、`id`、`labelText`（aria-label / label[for] / 祖先 label / placeholder / title）、`placeholder`、`aria-label` 规范化小写后：先精确相等，再包含匹配（支持 `k.includes(v)`，要求 `v.length > 1`）。
- **赋值规则**：
  - `<select>`：value 完全匹配 → 文本规范化完全匹配 → 文本包含；失败记录 `{ ok:false, error:"option not found: ...", options:[{value,text}×≤30] }`。
  - 复选/单选 / `aria-checked` / `role=checkbox|switch`：布尔值或 truthy 字符串（`true/1/yes/on/checked`），状态不同则点击。
  - 文本类：对象值 `JSON.stringify`，其余 `String()`；`setNativeValue` + `input`/`change` 事件；`input/textarea` 严格相等，`contenteditable` 空白折叠比较。
- **`--submit`**：填充后调用无目标 `submit`（第一个可见表单/提交按钮），并默认等待加载稳定 800ms（`--no-wait` 跳过）。
- **返回**：

```json
{
  "ok": true,
  "action": "fill-form",
  "filled_count": 2,
  "not_found": [],
  "results": [
    { "key": "用户名", "ok": true, "verified": true, "ref": "1", "field": { "...describe..." }, "value": "alice" }
  ],
  "url": "https://...",
  "submitted": true,
  "after": { "url": "https://...", "title": "..." }
}
```

- 若所有 key 均未匹配到字段（`not_found.length && filled_count === 0`）：`--json` 会先输出 `{ ok: false, action: "fill-form", ... }`，随后抛 `BrowserCommandError`，code `FIELDS_NOT_FOUND`（hint：先运行 `wpro browser forms`）。

### 5.3 `clear-form [--form N] [--all]`

- 作用域优先级：`--form N` → 第 N 个 `<form>`；否则未传 `--all` 且页面存在 `<form>` → 第一个表单；否则整个 `document`。
- 跳过 `hidden/submit/button/reset/image/file` 类型、不可见、`disabled`、`readOnly` 字段。
- 清空方式：`<select>` 恢复 `defaultSelected` 项（否则第一项）并派发事件；checkbox/radio 置 `checked=false`；文本类 `setNativeValue('')`。
- **返回**：

```json
{
  "ok": true,
  "action": "clear-form",
  "scope": "form #1",
  "cleared_count": 3,
  "fields": [
    { "tag": "input", "name": "username", "ref": "1", "cleared": true, "had_value": true }
  ]
}
```

  `scope` 取值 `document` 或 `form #N`；`select` 字段额外含 `value`，复选字段含 `value: false`。失败抛 `CLEAR_FORM_FAILED`。

### 5.4 `submit [target]`

见 §4.12；同时承担表单 CRUD 的提交动作。

---

## 6. 内容提取

### 6.1 `extract`（别名 `read`）

```bash
wpro browser extract [--selector S] [--start N] [--chunk N] [--full] [--format md|text]
```

- **根节点**：`--selector` 指定元素（无效选择器报错 `Invalid selector`；不存在报 `Selector not found`）；否则依次取 `main` → `article` → `[role=main]` → `body` → `documentElement`。
- **克隆与清理**：移除 `script, style, noscript, template, svg, canvas, iframe, nav, header, footer, aside, [role=navigation|banner|contentinfo|complementary], [aria-hidden="true"], [hidden]`；移除元素上的 `on*`、`style`、`data-*`、`aria-hidden` 属性与 `input[type=hidden]`。
- **Markdown 规则**：
  - 标题 `h1..h6` → `#..######`；段落 `p`；`br`；`hr` → `---`。
  - 链接 → `[text](绝对URL)`（`javascript:` / `#` 仅保留文本）；图片 → `![alt](绝对URL)`（跳过 `data:`）。
  - `strong/b` → `**text**`；`em/i` → `*text*`；`code` → `` `text` ``；`pre` → 围栏代码块；`blockquote` → `> ` 行。
  - `ul/ol` → `- ` / `1. ` 列表；`table` → GFM 表格（首行含 `th` 作为表头，否则表头为 `col1..colN`；单元格 `|` 转义）。
  - `div/section/article/main/...` 增加换行包裹；连续 3+ 换行压缩为 2。
- **文本模式（`--format text`）**：不做分块；`content` 为清理后克隆的 `textContent` 空白折叠结果（**最多 20000 字符**）；`total_chars` 为折叠后文本完整长度。
- **Markdown 模式（默认）与分块**：
  - `--full`：一次性返回全部 markdown，`start: 0`，`end: total`，`next_start_char: null`。
  - 默认 `--chunk 20000`（限制在 `100..200000` 之间），`--start` 默认 `0`（负数按 0）。
  - 当 `hardEnd = start + chunk < total` 时，在分块尾部 15%（`floor(chunk*0.15)`）窗口内回退到最近的段落分隔 `\n\n`（保留分隔符）；找不到则回退到最近的单个 `\n`；找不到则硬切。
  - `next_start_char = end < total ? end : null`；`start >= total` 时返回空 `content`、`next_start_char: null`。
- **返回（Markdown）**：

```json
{
  "url": "https://...",
  "title": "...",
  "description": "meta[name=description]",
  "h1": "页面 h1 文本",
  "total_chars": 51234,
  "start": 0,
  "end": 20000,
  "next_start_char": 20000,
  "content": "...markdown..."
}
```

- **返回（`--format text`）**：`{ url, title, description, total_chars, content }`。
- **错误**：`EXTRACT_FAILED`（选择器无效/不存在、无内容根）。

### 6.2 `text [selector] [--max N]`

- 无 selector 取 `body.innerText || textContent`；`--max` 默认 `200000` 字符，超出截断。
- **返回**：`{ url, title, length, truncated, text }`（`length` 为截断后长度）。
- **错误**：选择器无效/不存在 `TEXT_FAILED`。

### 6.3 `html [selector] [--max N]`

- 无 selector 取 `document.documentElement.outerHTML`；`--max` 默认 `200000`。
- **返回**：`{ url, title, length, truncated, html }`。
- **错误**：`HTML_FAILED`。

### 6.4 `table [selector] [--index N]`（别名 `tables`）

- 无 selector 处理全部 `<table>`；给定 selector 时匹配 `<table>` 直接处理，否则提取其内部所有嵌套 `<table>`。
- 仅处理有非空行的表格；行取可见 `tr`，单元格取可见行内 `th, td`（空白折叠）。
- 首行含 `th` → 第一行为 `headers`（空表头补 `colN`），其余 `rows`；否则 `headers = col1..colN`，所有非空行为 `rows`。
- `--index N` 仅保留 `index === N`（1-based）的表格。
- **返回**：

```json
{
  "action": "table",
  "count": 1,
  "tables": [
    {
      "index": 1,
      "headers": ["名称", "价格"],
      "rows": [["苹果", "5"]],
      "row_count": 1,
      "visible": true
    }
  ]
}
```

  `action` 保留用户输入的 `table` 或 `tables`。
- **无表格**：先输出 `{ action, count: 0, tables: [] }`（文本模式打印 `(未发现表格)`），随后抛 `BrowserCommandError`，code `NO_TABLES`（hint 建议 `--selector` 或 `wait`）。`--json` 下会先输出空结果 JSON 再输出错误 JSON。
- **错误**：`TABLES_FAILED`（选择器非法）。

### 6.5 `links [selector] [--limit N]`

- 默认 `document`，指定 selector 时在该元素内查询；`--limit` 默认 `100`。
- 收集可见 `a[href]`：仅 `http(s)` 绝对链接、文本非空（`innerText` / `aria-label` / `title` 规范化）、按 `href` 去重、`text` 最多 200 字符。
- **返回**：`{ action: "links", count, links: [ { text, url } ] }`。
- **错误**：选择器非法或不存在 `LINKS_FAILED`。

---

## 7. 其它动作

### 7.1 `screenshot [file] [--output <path>] [--full] [--format png|jpeg] [--quality N]`

- 参数：输出路径取第一个位置参数或 `--output`；`--full` 全页；`--format` 默认 `png`（`jpeg` / `jpg` → `jpeg`）；`--quality` 0-100（仅 `jpeg` 生效）。
- 扩展实现：需要 `fullPage` / `width` / `height` 时先 `Emulation.setDeviceMetricsOverride`（全页用 `Page.getLayoutMetrics` 的 `cssContentSize || contentSize` 计算高度），`Page.captureScreenshot` 后 finally 中 `Emulation.clearDeviceMetricsOverride`；扩展返回 base64 字符串。
- **CLI 输出行为**：
  - 未给路径且 `--json`：不落盘，返回 `{ ok: true, action: "screenshot", base64, format }`。
  - 给了路径：写文件（自动创建父目录），JSON `{ ok: true, action: "screenshot", path, bytes }`。
  - 未给路径且非 `--json`：保存到当前目录 `screenshot-<毫秒时间戳>.<png|jpg>`，文本输出 `✓ 截图已保存: <path> (size)`。
- 扩展 `screenshot` 原始能力还支持 `width` / `height` 参数（`browser` CLI 未暴露）。

### 7.2 `cookies [--url <url>] [--domain <domain>]`

- 必须提供 `--url` 或 `--domain` 作为范围，否则 `ARGUMENT_ERROR`（避免导出全部 Cookie）。
- 调用 `chrome.cookies.getAll({ url?, domain? })`。
- **返回**：

```json
{
  "action": "cookies",
  "count": 2,
  "cookies": [
    {
      "name": "sid",
      "value": "...",
      "domain": ".example.com",
      "path": "/",
      "secure": true,
      "httpOnly": true,
      "expirationDate": 1799999999
    }
  ]
}
```

  文本表格仅截断显示超长 value，JSON 保留完整值。

### 7.3 `tabs`

```bash
wpro browser tabs                    # 等价 tabs list
wpro browser tabs list
wpro browser tabs new [http(s) URL]  # 仅允许 http/https
wpro browser tabs select <index>
wpro browser tabs close [index]
```

| 子命令 | 行为 | JSON 返回 |
| --- | --- | --- |
| `list` | 列出当前会话容器内的可调试标签页（`http/https/about:blank/data:`） | `{ action: "tabs", op: "list", tabs: [ { index, page?, url, title, active } ] }` |
| `new [url]` | 若会话不存在则创建自有会话租约；否则在容器窗口新建标签页并设为 `preferredTabId`；拒绝非 http/https URL | `{ ok: true, action: "tabs", op: "new", url, page }` |
| `select <index>` | 选中列表第 index（0-based）项并切为 active；同时更新 `page` | `{ ok: true, action: "tabs", op: "select", selected: true, page }` |
| `close [index]` | 指定 index 关闭对应标签页；省略则关闭当前会话标签页；若是会话主标签页则释放租约 | `{ ok: true, action: "tabs", op: "close", closed: <旧 page 或省略> }` |

- **绑定会话限制**：`bind` 绑定的用户标签页（borrowed）仅允许 `list`；`new/select/close` 返回扩展错误码 `bound_tab_mutation_blocked`。
- 索引错误/未知子命令分别返回扩展/CLI 错误（`Tab index N not found` / `USAGE_ERROR`）。

### 7.4 `bind`

- 释放当前会话已拥有的自动化租约；在当前最后聚焦窗口（`lastFocusedWindow`）中取 active 且可调试的标签页，否则取该窗口第一个可调试标签页；无可用标签页返回 `errorCode: "bound_tab_not_found"`。
- 绑定后会话 `kind: "bound"`、`owned: false`，扩展不关闭该标签页，空闲超时为 `-1`（永不过期）；若先前绑定过其它标签页会先 detach。
- CLI 将 `boundSession` / `boundAt` 写入 `~/.webcli-pro/config.json`。
- **返回**：`{ ok: true, action: "bind", url, title, session, page }`。

### 7.5 `close`

- 发送扩展 `close-window`（请求超时 20 秒）：释放会话租约；自有会话关闭其标签页并 detach；绑定会话仅 detach，不关闭用户标签页。
- 若 `config.json` 中 `boundSession === session` 则删除该记录。
- **返回**：`{ ok: true, closed: true, session }`。

### 7.6 `network start [pattern]` / `network read`

- `start`：扩展 `ensureAttached` + `Network.enable`，按 `pattern`（以 `|` 分隔多个子串）过滤 URL；空 pattern 捕获全部。返回 `{ ok: true, started: true }`。
- 捕获事件：
  - `Network.requestWillBeSent`：创建条目（`kind: "cdp"`, `url`, `method`, `requestHeaders`, `timestamp`），并记录请求体：`requestBodyKind`（`"string"` / `"empty"`）、`requestBodyPreview`（最多 `1MB` 字符，超长截断）、`requestBodyFullSize`、`requestBodyTruncated`；优先用 `Network.getRequestPostData` 补全。
  - `Network.responseReceived`：`responseStatus`、`responseContentType`、`responseHeaders`。
  - `Network.loadingFinished`：尝试 `Network.getResponseBody`，记录 `responsePreview`（最多 `8MB` 字符，base64 时加 `base64:` 前缀）、`responseBodyFullSize`、`responseBodyTruncated`。
- `read`：返回当前缓冲条目并**清空**（drain）。CLI 返回 `{ action: "network", count, entries }`。
- 未 `start` 时 `read` 返回空数组。
- 子命令缺失/错误抛 `USAGE_ERROR`。

### 7.7 `dialog <accept|dismiss> [text]`

- 通过 CDP `Page.handleJavaScriptDialog` 处理 JS `alert` / `confirm` / `prompt`。
- 第一个参数非 `dismiss`（含缺省）即 `accept: true`；其余位置参数以空格拼接作为 `promptText`（可选）。
- **返回**：`{ ok: true, action: "dialog", accept, ...cdpResult }`（`cdpResult` 通常为空对象）。

### 7.8 `cdp <Domain.method> [jsonParams]`

- 直接调用扩展允许列表内的 CDP 方法（白名单见 [daemon-protocol.md](./daemon-protocol.md#5-cdp-白名单)）；不在列表返回扩展错误 `CDP method not permitted: <method>`。
- `jsonParams` 可选，多个位置参数拼接为一个 JSON 字符串；非法 JSON 抛 `ARGUMENT_ERROR`。
- 扩展路由：若 `params.frameId` 为字符串且 `params.sessionId === "target"`，则把命令发往该 frame 的独立 target（`targetUrl` 可作为路由提示）；`sessionId`、`targetUrl` 总会被剥离，非 target 路由时保留 `frameId`。
- **返回**：`{ ok: true, method, result }`；文本模式打印 `result` 的格式化 JSON。

---

## 8. 会话与生命周期要点

- **surface=browser**：默认 `foreground`；租约生命周期 `persistent`，空闲超时 **600s**（交互式），每次命令（`handleCommand` 入口）重置；`bind` 后无超时。
- **surface=adapter**：默认 `background`；租约生命周期默认 `ephemeral`，空闲超时 **30s**；适配器命令声明 `siteSession: "persistent"` 时无空闲超时（如 `qqdocs` / `xiaohongshu`）。可通过命令字段 `windowMode` / `siteSession` / `idleTimeout`（秒）覆盖。
- **容器**：自有会话分别在扩展维护的 `WebCLI Browser`（browser）或 `WebCLI Adapter`（adapter）标签组对应的自有窗口内运行；`foreground` 模式会激活并聚焦窗口，`background` 不抢焦点。
- **`page`（targetId）**：扩展在返回中携带 `page`；CLI 在会话内记住并在后续命令透传，用于在多标签页场景定位目标；tab 切换/关闭/绑定会更新/清空。
- 更详细的扩展端租约、窗口和错误语义见 [daemon-protocol.md](./daemon-protocol.md)，错误码见 [errors.md](./errors.md)。
