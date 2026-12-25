---
name: webcli-pro
description: Use WebCli_PRO (wpro CLI) to automate the local Chrome browser via a Chrome extension + bridge daemon — generic web control (forms CRUD, click/type/select/check/upload/drag, extract text/markdown/tables/links, screenshots, tabs) and built-in site adapters for Baidu search/hot, Tencent Docs (docs.qq.com), and Xiaohongshu search/note. Use when a task needs real-browser actions, extracting web content, filling forms, or these three sites.
---

# WebCli_PRO (`wpro`)

WebCli_PRO runs commands in the user's real logged-in Chrome through a local bridge daemon (127.0.0.1:19825) and a Chrome extension. User data lives in `~/.webcli-pro` (override `WEBCLI_PRO_HOME`).

## Preflight

```bash
wpro doctor                 # check daemon + extension connection
wpro list --json            # list adapters and commands
```

If daemon is not running: `wpro daemon start`. If extension is disconnected, ask the user to load `WebCli_PRO/extension` in `chrome://extensions` (or the compatible WebCLI extension) and refresh it.

Always use `--json` for machine parsing. Exit codes: `AUTH_REQUIRED` = 2, `ARGUMENT_ERROR`/`USAGE_ERROR` = 64, other = 1.

## Generic browser control

Syntax: `wpro browser [<session>] <action> [args...] [--json]`
Default session is `default`; reuse the same session for a workflow and `close` it when done.

Typical workflow:
1. `wpro browser open <url> --json`
2. `wpro browser state --json` → gives `[N]` refs for interactive elements
3. Act with refs or semantic targets (`"text"`, `text=`, `css=`, `label=`, `placeholder=`, `name=`, `aria=`, `xpath=`):
   - `click`, `dblclick`, `hover`, `focus`
   - `fill <target> <value>`, `type <target> <text>`, `clear <target>`, `value <target>`, `press <key>`
   - `select <target> <option>`, `check` / `uncheck`
   - `upload <target> <file...>`, `drag <from> <to>`, `scroll`, `wait selector|text|url|fn|time|download ...`
4. Forms CRUD:
   - Inspect: `wpro browser forms [--json]`
   - Fill: `wpro browser fill-form --field key=value --field ... [--form N] [--submit]` or `--data '{...}'` / `--file data.json`
   - Clear: `wpro browser clear-form [--form N] [--all]`
   - Submit: `wpro browser submit [target] [--no-wait]`
5. Read/extract:
   - `extract [--selector S] [--full] [--format md|text]` (paginated Markdown by default; use `--full` for whole page)
   - `text [selector]`, `html [selector]`, `table [selector]`, `links [selector] [--limit N]`
6. Other: `screenshot [file] [--full]`, `cookies --url U|--domain D`, `tabs list|new|select|close`, `frames`, `eval <code>`, `network start|read`, `bind`, `close`, `dialog`, `cdp`.

Keep outputs small when reading large pages: use `extract --chunk N --start M`, `text --max N`, `links --limit N`.

## Site adapters

### Baidu (public, no login)

```bash
wpro baidu search "关键词" --limit 5 --json
wpro baidu hot --limit 10 --json
```
Returns `{rank,title,url,source,abstract}` for search and `{rank,title,hot,desc,url}` for hot. Captcha/verification page yields a COMMAND_FAILED error with a retry hint.

### Tencent Docs (requires browser login at docs.qq.com)

```bash
wpro qqdocs status --json                         # logged_in true/false + account (never throws for login)
wpro qqdocs list recent --limit 50 --json         # recent | mydoc | stared | trash | storage | <desktop URL>
wpro qqdocs open "<url|id>" --type doc --json
wpro qqdocs read "<url|id>" --json                # text/markdown/tables/editable; omit target to read last opened
wpro qqdocs create "标题" --type doc --json       # UI automation: New → Doc/Sheet/Slide/Form/Smart Sheet
wpro qqdocs append "<url|id>" "第一行" "第二行" --json   # appends to contenteditable editor and verifies change
wpro qqdocs search "关键词" --limit 10 --json
```
If `AUTH_REQUIRED` (exit 2): ask the user to log into https://docs.qq.com/desktop/ in the Chrome profile, then retry. `append` is for online docs (doc); read-only or non-doc types fail with explanatory hints. `read` on canvas-rendered docs/sheets briefly brings the automation window to front to copy content via the clipboard (original clipboard restored). UI selectors may need adjustment if Tencent Docs changes its DOM.

### Xiaohongshu (requires login, risk consent + rate limit)

First use needs consent: interactive `yes`, or `wpro consent xiaohongshu --yes`, or add `--yes`.

```bash
wpro xiaohongshu search "关键词" --limit 10 --json
wpro xiaohongshu note "<url|24-hex-id>" --comments 20 --json
```
- Built-in rate limit defaults: min interval 15s, daily 30 calls (`~/.webcli-pro/rate-limit-config.json` overrides). Do not bypass; if rate-limited or captcha appears, stop and wait.
- Never use the user's main account for high-frequency automation. Warn once if the user asks for aggressive scraping.
- `AUTH_REQUIRED` means login wall/captcha — ask the user to log in at https://www.xiaohongshu.com and solve verification manually.
- `note` returns structured fields plus `markdown`.

## Custom adapters

Personal adapters go in `~/.webcli-pro/clis/*.js`; define with `cli({ site, name, access: 'read'|'write', args, func(page, kwargs) })` imported from `src/registry.js`. Return `{ data, text?, columns?, rows?, title? }`. See README.md for a full example.
