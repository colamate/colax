import fs from 'node:fs';
import path from 'node:path';
import { Page } from '../page.js';
import { BrowserCommandError, CliError, ArgumentError, UsageError } from '../errors.js';
import {
  runtime,
  readJsonFile,
  writeJsonFile,
  configFile,
  ensureHome,
} from '../config.js';
import {
  printJson,
  printTable,
  printKV,
  color,
  renderTable,
  formatBytes,
} from '../format.js';

const BROWSER_HELP = `
${color('bold', '通用浏览器操控（wpro browser）')}

用法: wpro browser [<session>] <action> [args...] [options]
  默认 session 为 "default"（可用 --session <name> 或首个位置参数指定）。
  同一 session 复用同一个自动化标签页；标签页与浏览器窗口由扩展管理。

${color('cyan', '─ 导航与状态 ─')}
  open <url>                 打开 URL 并等待加载
  back | reload              后退 / 刷新
  url | title                读取当前地址 / 标题
  state [--max N]            页面交互元素快照（分配 [N] 引用，供 click/fill 等使用）
  find <query> [--exact]     查找元素（CSS / text= / label= / placeholder= / name= / aria= / 引用编号）
  frames                     列出跨域 iframe
  eval <code>                在页面上下文执行 JS 表达式（支持 await / Promise）
  eval --file <path>         从文件读取 JS 执行

${color('cyan', '─ 交互动作 ─')}
  click <target> [--js]      点击（原生 CDP 鼠标事件，失败回退 JS click）
  dblclick <target>          双击
  hover <target>             悬停
  focus <target>             聚焦
  fill <target> <value>      直接设值并触发 input/change（支持 input/textarea/contenteditable/复选）
  type <target> <text>       聚焦后原生输入（Input.insertText，失败回退设值）
  press <key>                按键，如 Enter / Tab / Escape / Cmd+A / Control+Shift+Z
  select <target> <option>   选择 <select> 选项（value / 文本 / 模糊匹配）
  check <target> / uncheck <target>
  clear <target>             清空输入框
  value <target>             读取输入值
  submit [target]            提交表单或点击提交按钮
  upload <target> <file...>  向文件输入控件上传本地文件
  drag <from> <to>           拖拽元素到目标元素
  scroll [down|up|top|bottom] [amount]
  wait <kind> <value?> [--timeout MS]   kind: selector|text|url|fn|time|download

${color('cyan', '─ 表单 CRUD ─')}
  forms [index]              检查页面表单与字段（分配引用，列出选项/必填/当前值）
  fill-form --data '{"字段":"值"}' [--form N] [--submit]
  fill-form --field 用户名=alice --field 密码=secret [--form N] [--submit]
  fill-form --file data.json [--form N] [--submit]
  clear-form [--form N] [--all]   清空表单字段（默认第一个表单；--all 清空整页字段）
  submit [target]            提交表单

${color('cyan', '─ 内容提取 ─')}
  extract [--selector S] [--start N] [--chunk N] [--full] [--format md|text]
  text [selector] [--max N]            页面可见文本
  html [selector] [--max N]            元素 outerHTML
  table [selector] [--index N]         提取表格（表头 + 行）
  links [selector] [--limit N]         提取页面链接

${color('cyan', '─ 其它 ─')}
  screenshot [file] [--full] [--format png|jpeg] [--quality N]
  cookies [--url U | --domain D]       读取 Cookie（需指定范围）
  tabs [list] | tabs new [url] | tabs select <index> | tabs close [index]
  bind                       绑定当前用户标签页（不新建自动化标签页）
  close                      关闭会话拥有的标签页并释放会话
  network start [pattern] | network read
  dialog accept|dismiss [text]         处理 JS alert/confirm/prompt（需触发前调用）
  cdp <method> [jsonParams]  调用扩展白名单内的 CDP 方法
  daemon status|start|stop   本地 bridge daemon 管理

${color('cyan', '─ 定位目标语法 ─')}
  1 / [1] / @1               使用 state / find / forms 分配的引用编号
  "登录" / text=登录          按可见文本匹配
  css=#search / #search       按 CSS 选择器
  xpath=//button[...]        按 XPath
  label=用户名 / placeholder=请输入 / name=q / aria=Search

${color('cyan', '─ 全局选项 ─')}
  --json                     输出 JSON
  --session <name>           会话名（默认 default）
  --context <id>             指定浏览器 Profile
  --window <foreground|background>
  --timeout <ms>             超时
  --debug                    打印错误堆栈
`;

function boolFlag(v) {
  return v === true || v === 'true' || v === '1' || v === 'yes';
}

function numFlag(v, fallback) {
  if (v === undefined || v === null || v === true) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function getPage(session, flags = {}) {
  return new Page(session, {
    surface: 'browser',
    windowMode: flags.window || runtime.windowMode,
    contextId: flags.context || runtime.contextId,
  });
}

function makeSession(flags) {
  return flags.session || runtime.session || 'default';
}

function outputKi(result, textFn) {
  if (runtime.json || runtime.format === 'json') {
    printJson(result);
    return;
  }
  textFn(result);
}

function describeValue(el) {
  if (el.value !== undefined && el.value !== '') return el.value;
  if (el.text) return el.text;
  return '';
}

function tagsForEl(el) {
  const parts = [el.tag || ''];
  if (el.type) parts.push(`[${el.type}]`);
  return parts.join('');
}

async function runAction(session, action, rest, flags) {
  const page = getPage(session, flags);
  const target = rest[0];

  switch (action) {
    case 'open':
    case 'goto':
    case 'navigate': {
      if (!rest[0]) throw new ArgumentError('用法: wpro browser <session> open <url>');
      const data = await page.goto(rest[0], { settleMs: numFlag(flags.settle, 1200), wait: !flags['no-wait'] });
      const after = await page.evaluate('({ url: location.href, title: document.title })').catch(() => ({}));
      const result = { url: after.url || rest[0], title: after.title || '', page: page._page, ...(data || {}) };
      outputKi(result, (r) => printKV([['URL', r.url], ['Title', r.title || color('dim', '(空)')]]));
      return;
    }
    case 'back': {
      await page.back();
      const url = await page.url();
      outputKi({ url }, (r) => printKV([['URL', r.url]]));
      return;
    }
    case 'reload': {
      await page.reload();
      const url = await page.url();
      outputKi({ url }, (r) => printKV([['URL', r.url]]));
      return;
    }
    case 'url': {
      const url = await page.url();
      outputKi({ url }, (r) => process.stdout.write(r.url + '\n'));
      return;
    }
    case 'title': {
      const title = await page.title();
      outputKi({ title }, (r) => process.stdout.write(r.title + '\n'));
      return;
    }
    case 'state': {
      const snap = await page.state({ max: numFlag(flags.max, 120) });
      outputKi(snap, (s) => {
        process.stdout.write(`${color('bold', s.title || '(无标题)')}\n${color('dim', s.url)}\n`);
        process.stdout.write(color('gray', `交互元素 ${s.count}/${s.total_matched} · 视口 ${s.viewport.width}x${s.viewport.height} · 滚动 ${s.scrollY}/${s.scrollHeight}`) + '\n\n');
        printTable(
          [
            { key: 'ref', label: '#', max: 4 },
            { key: 'element', label: '元素', max: 18 },
            { key: 'text', label: '文本/值', max: 48 },
            { key: 'href', label: '链接', max: 44 },
          ],
          s.elements.map((el) => ({
            ref: el.ref ?? '',
            element: tagsForEl(el) + (el.name ? `#${el.name}` : '') + (el.checked !== undefined ? (el.checked ? ' ✓' : ' ☐') : ''),
            text: el.text || el.placeholder || el.ariaLabel || '',
            href: el.href || '',
          })),
        );
        process.stdout.write(color('dim', '\n提示: 用引用编号操作，如 wpro browser click 3 / wpro browser fill 2 "hello"') + '\n');
      });
      return;
    }
    case 'find': {
      if (!rest[0]) throw new ArgumentError('用法: wpro browser <session> find <query> [--exact] [--limit N]');
      const res = await page.find(rest[0], { exact: boolFlag(flags.exact), limit: numFlag(flags.limit, 20) });
      outputKi(res, (r) => {
        if (!r.entries?.length) {
          process.stderr.write(color('yellow', `未找到匹配: ${r.query}\n`));
          return;
        }
        printTable(
          [
            { key: 'ref', label: '#', max: 4 },
            { key: 'element', label: '元素', max: 18 },
            { key: 'text', label: '文本/值', max: 48 },
            { key: 'href', label: '链接', max: 44 },
          ],
          r.entries.map((el) => ({
            ref: el.ref,
            element: tagsForEl(el) + (el.name ? `#${el.name}` : ''),
            text: el.text || el.placeholder || el.ariaLabel || '',
            href: el.href || '',
          })),
        );
      });
      if (!res.entries?.length) throw new BrowserCommandError(`未找到匹配元素: ${rest[0]}`, 'TARGET_NOT_FOUND');
      return;
    }
    case 'eval': {
      let code = rest.join(' ');
      if (flags.file) code = fs.readFileSync(path.resolve(String(flags.file)), 'utf8');
      if (!code) throw new ArgumentError('用法: wpro browser <session> eval <code> | --file <path>');
      const result = await page.evaluate(code);
      outputKi({ result }, (r) => {
        if (typeof r.result === 'string') process.stdout.write(r.result + (r.result.endsWith('\n') ? '' : '\n'));
        else process.stdout.write(JSON.stringify(r.result, null, 2) + '\n');
      });
      return;
    }
    case 'click': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> click <target> [--js]');
      const res = await page.click(target, { js: boolFlag(flags.js), exact: boolFlag(flags.exact) });
      outputKi({ ok: true, action: 'click', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已点击 ${summarizeTarget(r.target)}（${r.method}）\n`));
      return;
    }
    case 'dblclick': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> dblclick <target>');
      const res = await page.dblclick(target, { exact: boolFlag(flags.exact) });
      outputKi({ ok: true, action: 'dblclick', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已双击 ${summarizeTarget(r.target)}（${r.method}）\n`));
      return;
    }
    case 'hover': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> hover <target>');
      const res = await page.hover(target);
      outputKi({ ok: true, action: 'hover', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已悬停 ${summarizeTarget(r.target)}\n`));
      return;
    }
    case 'focus': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> focus <target>');
      const res = await page.focus(target);
      outputKi({ ok: true, action: 'focus', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已聚焦 ${summarizeTarget(r.target)}\n`));
      return;
    }
    case 'fill': {
      if (rest.length < 2) throw new ArgumentError('用法: wpro browser <session> fill <target> <value>');
      const res = await page.fill(target, rest.slice(1).join(' '), { exact: boolFlag(flags.exact), blur: boolFlag(flags.blur) });
      outputKi({ ok: true, action: 'fill', ...res }, (r) => {
        process.stdout.write(`${color(r.verified === false ? 'yellow' : 'green', r.verified === false ? '⚠' : '✓')} 已填充 ${summarizeTarget(r.target)} → ${JSON.stringify(r.actual ?? '')}${r.verified === false ? '（值校验不一致）' : ''}\n`);
      });
      return;
    }
    case 'type': {
      if (rest.length < 2) throw new ArgumentError('用法: wpro browser <session> type <target> <text>');
      const res = await page.type(target, rest.slice(1).join(' '), { exact: boolFlag(flags.exact), clear: flags.clear !== false });
      outputKi({ ok: true, action: 'type', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已输入 ${summarizeTarget(r.target)} → ${JSON.stringify(r.actual ?? '')}（${r.method}）\n`));
      return;
    }
    case 'press': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> press <key>');
      const res = await page.pressKey(target);
      outputKi({ ok: true, action: 'press', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已按键 ${r.pressed}\n`));
      return;
    }
    case 'clear': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> clear <target>');
      const res = await page.fill(target, '', { exact: boolFlag(flags.exact) });
      outputKi({ ok: true, action: 'clear', ...res }, () => process.stdout.write(`${color('green', '✓')} 已清空 ${summarizeTarget(res.target)}\n`));
      return;
    }
    case 'value': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> value <target>');
      const value = await page.value(target);
      outputKi({ value }, (r) => process.stdout.write(String(r.value ?? '') + '\n'));
      return;
    }
    case 'select': {
      if (rest.length < 2) throw new ArgumentError('用法: wpro browser <session> select <target> <option>');
      const res = await page.select(target, rest.slice(1).join(' '));
      outputKi({ ok: true, action: 'select', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已选择 ${JSON.stringify(r.text)} (value=${JSON.stringify(r.value)})\n`));
      return;
    }
    case 'check':
    case 'uncheck': {
      if (!target) throw new ArgumentError(`用法: wpro browser <session> ${action} <target>`);
      const want = action === 'check';
      const res = await page.check(target, want);
      outputKi({ ok: true, action, ...res }, (r) => process.stdout.write(`${color(r.verified === false ? 'yellow' : 'green', '✓')} ${summarizeTarget(r.target)} 勾选状态: ${r.checked ? '选中' : '未选中'}\n`));
      return;
    }
    case 'submit': {
      const res = await page.submit(target ?? null);
      if (!boolFlag(flags['no-wait'])) await page.waitForLoad({ settleMs: numFlag(flags.settle, 800) }).catch(() => {});
      const after = await page.evaluate('({ url: location.href, title: document.title })').catch(() => ({}));
      outputKi({ ok: true, action: 'submit', ...res, after }, (r) => process.stdout.write(`${color('green', '✓')} 已提交（${r.method}）${r.after?.url ? ' → ' + r.after.url : ''}\n`));
      return;
    }
    case 'forms':
    case 'form': {
      const index = rest[0] !== undefined ? numFlag(rest[0], null) : flags.form !== undefined ? numFlag(flags.form, null) : null;
      const res = await page.forms({ index });
      outputKi(res, (r) => {
        process.stdout.write(`${color('bold', r.title || '(无标题)')}\n${color('dim', r.url)}\n`);
        process.stdout.write(color('gray', `表单数: ${r.form_count} · 未归属表单字段: ${r.loose_fields?.length || 0}`) + '\n\n');
        for (const form of r.forms) {
          const title = `form #${form.index}` + (form.id ? `#${form.id}` : '') + (form.name ? `[name=${form.name}]` : '');
          process.stdout.write(color('bold', title) + color('dim', `  action=${form.action || '-'} method=${form.method || '-'}`) + '\n');
          printFields(form.fields);
          process.stdout.write('\n');
        }
        if (r.loose_fields?.length) {
          process.stdout.write(color('bold', '未包含在 <form> 中的字段:') + '\n');
          printFields(r.loose_fields);
          process.stdout.write('\n');
        }
        if (!r.forms.length && !(r.loose_fields || []).length) process.stdout.write(color('dim', '(未发现表单字段)') + '\n');
        process.stdout.write(color('dim', '提示: 用引用编号或字段名填充，如 wpro browser fill-form --field 用户名=alice --submit\n') + '\n');
      });
      return;
    }
    case 'fill-form': {
      const data = collectFormData(flags);
      if (!Object.keys(data).length) throw new ArgumentError('用法: wpro browser <session> fill-form --data \'{"字段":"值"}\' | --field 字段=值 ... | --file data.json [--form N] [--submit]');
      const res = await page.fillForm(data, { formIndex: flags.form !== undefined ? numFlag(flags.form, 1) : null });
      if (boolFlag(flags.submit)) {
        await page.submit(null);
        if (!boolFlag(flags['no-wait'])) await page.waitForLoad({ settleMs: numFlag(flags.settle, 800) }).catch(() => {});
        res.submitted = true;
      }
      res.after = await page.evaluate('({ url: location.href, title: document.title })').catch(() => ({}));
      if (res.not_found?.length && !res.filled_count) {
        if (runtime.json) printJson({ ok: false, action: 'fill-form', ...res });
        throw new BrowserCommandError(`所有字段均未找到: ${res.not_found.join(', ')}`, 'FIELDS_NOT_FOUND', '先运行 wpro browser forms 查看表单字段名');
      }
      outputKi({ ok: true, action: 'fill-form', ...res }, (r) => {
        printTable(
          [
            { key: 'ok', label: '状态', max: 4 },
            { key: 'key', label: '字段', max: 24 },
            { key: 'value', label: '值', max: 40 },
            { key: 'error', label: '说明', max: 36 },
          ],
          (r.results || []).map((x) => ({ ok: x.ok ? (x.verified === false ? '⚠' : '✓') : '✗', key: x.key, value: x.ok ? JSON.stringify(x.value ?? '') : '', error: x.error || (x.verified === false ? '值校验不一致' : '') })),
        );
        if (r.not_found?.length) process.stderr.write(color('yellow', `未找到字段: ${r.not_found.join(', ')}\n`));
        if (r.submitted) process.stdout.write(`${color('green', '✓')} 已提交表单${r.after?.url ? ' → ' + r.after.url : ''}\n`);
      });
      return;
    }
    case 'clear-form': {
      const res = await page.clearForm({
        formIndex: flags.form !== undefined ? numFlag(flags.form, 1) : null,
        all: boolFlag(flags.all),
      });
      outputKi({ ok: true, action: 'clear-form', ...res }, (r) => {
        process.stdout.write(`${color('green', '✓')} 已清空 ${r.scope} 中的 ${r.cleared_count} 个字段\n`);
        if (r.fields?.length) {
          printTable(
            [
              { key: 'ref', label: '#', max: 4 },
              { key: 'tag', label: '类型', max: 12 },
              { key: 'name', label: '名称', max: 26 },
              { key: 'state', label: '结果', max: 10 },
            ],
            r.fields.map((f) => ({ ref: f.ref || '', tag: f.tag, name: f.name || '', state: f.cleared ? '✓ 已清空' : '未清空' })),
          );
        }
      });
      return;
    }
    case 'upload':
    case 'upload-file': {
      if (rest.length < 2) throw new ArgumentError('用法: wpro browser <session> upload <target> <file...>');
      const res = await page.upload(target, rest.slice(1));
      outputKi({ ok: true, action: 'upload', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已上传 ${r.count} 个文件: ${r.files.join(', ')}\n`));
      return;
    }
    case 'drag': {
      if (rest.length < 2) throw new ArgumentError('用法: wpro browser <session> drag <from> <to>');
      const res = await page.drag(rest[0], rest[1], { exact: boolFlag(flags.exact) });
      outputKi({ ok: true, action: 'drag', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 已拖拽 ${summarizeTarget(r.from.target)} → ${summarizeTarget(r.to.target)}（${r.method}）\n`));
      return;
    }
    case 'scroll': {
      const dir = rest[0] || 'down';
      const amount = numFlag(rest[1], 500);
      const res = await page.scroll(dir, amount);
      outputKi({ ok: true, ...res }, (r) => process.stdout.write(`${color('green', '✓')} 滚动到 ${r.scrollY}/${r.scrollHeight}\n`));
      return;
    }
    case 'wait': {
      const kind = rest[0];
      const value = rest.slice(1).join(' ');
      const timeoutMs = numFlag(flags.timeout, 10000);
      const o = {};
      if (kind === 'selector' || kind === 'text' || kind === 'url' || kind === 'fn') {
        if (!value) throw new ArgumentError(`用法: wpro browser <session> wait ${kind} <value> [--timeout ms]`);
        o[kind] = value;
        o.timeoutMs = timeoutMs;
      } else if (kind === 'time' || kind === 'ms') {
        if (kind === 'ms') o.time = numFlag(value, 1000) ? numFlag(value, 1000) / 1000 : 0;
        else o.time = numFlag(value, 1);
      } else if (kind === 'download') {
        o.download = value || true;
        o.timeoutMs = timeoutMs;
      } else if (!kind && flags.selector) {
        o.selector = String(flags.selector); o.timeoutMs = timeoutMs;
      } else if (!kind && flags.text) {
        o.text = String(flags.text); o.timeoutMs = timeoutMs;
      } else {
        throw new ArgumentError('用法: wpro browser <session> wait selector|text|url|fn|time|download <value> [--timeout ms]');
      }
      const res = await page.wait(o);
      if ((o.selector || o.text || o.url || o.fn) && res && res.matched === false) {
        throw new BrowserCommandError(`等待超时（${timeoutMs}ms）: ${kind}=${value}`, 'WAIT_TIMEOUT');
      }
      outputKi({ ok: true, ...res }, (r) => process.stdout.write(`${color('green', '✓')} 等待完成${r.url ? ' · ' + r.url : ''}\n`));
      return;
    }
    case 'extract':
    case 'read': {
      const res = await page.extract({
        selector: flags.selector ?? null,
        start: numFlag(flags.start, 0),
        chunk: numFlag(flags.chunk, 20000),
        full: boolFlag(flags.full),
        format: flags.format === 'text' ? 'text' : 'md',
      });
      outputKi(res, (r) => {
        process.stdout.write(`${color('bold', r.title || '(无标题)')}\n${color('dim', r.url)}\n`);
        process.stdout.write(color('gray', `总长度 ${r.total_chars} 字符` + (r.next_start_char != null ? ` · 下一段游标 --start ${r.next_start_char}` : ' · 已到末尾')) + '\n\n');
        process.stdout.write((r.content ?? '') + '\n');
      });
      return;
    }
    case 'text': {
      const res = await page.text({ selector: target ?? null, maxLen: numFlag(flags.max, 200000) });
      outputKi(res, (r) => process.stdout.write((r.text ?? '') + '\n'));
      return;
    }
    case 'html': {
      const res = await page.html({ selector: target ?? null, maxLen: numFlag(flags.max, 200000) });
      outputKi(res, (r) => process.stdout.write((r.html ?? '') + '\n'));
      return;
    }
    case 'table':
    case 'tables': {
      const tables = await page.tables(target ?? flags.selector ?? null, flags.index !== undefined ? numFlag(flags.index, null) : null);
      outputKi({ action, count: tables.length, tables }, (r) => {
        if (!r.tables.length) {
          process.stdout.write(color('dim', '(未发现表格)\n'));
          return;
        }
        r.tables.forEach((t, i) => {
          process.stdout.write(`${color('bold', `表格 #${t.index}`)} ${color('gray', `${r.tables[i].row_count} 行 × ${r.tables[i].headers.length} 列`)}\n`);
          printTable(r.tables[i].headers, r.tables[i].rows);
          process.stdout.write('\n');
        });
      });
      if (!tables.length) throw new BrowserCommandError('页面中未找到表格', 'NO_TABLES', '可尝试 --selector 或先 wait 等待页面加载');
      return;
    }
    case 'links': {
      const links = await page.links(target ?? flags.selector ?? null, numFlag(flags.limit, 100));
      outputKi({ action: 'links', count: links.length, links }, (r) => {
        if (!r.links.length) {
          process.stdout.write(color('dim', '(未发现链接)\n'));
          return;
        }
        printTable(
          [
            { key: 'text', label: '文本', max: 44 },
            { key: 'url', label: 'URL', max: 80 },
          ],
          r.links,
        );
      });
      return;
    }
    case 'screenshot': {
      const outPath = target || flags.output || '';
      const opts = {
        fullPage: boolFlag(flags.full),
        format: (flags.format === 'jpeg' || flags.format === 'jpg') ? 'jpeg' : 'png',
        quality: flags.quality !== undefined ? numFlag(flags.quality, 80) : undefined,
      };
      if (!outPath && runtime.json) {
        const res = await page.screenshot(opts);
        printJson({ ok: true, action: 'screenshot', base64: res.base64, format: opts.format });
        return;
      }
      const finalPath = outPath || `screenshot-${Date.now()}.${opts.format === 'jpeg' ? 'jpg' : 'png'}`;
      const res = await page.screenshot({ ...opts, path: finalPath });
      outputKi({ ok: true, action: 'screenshot', ...res }, (r) => process.stdout.write(`${color('green', '✓')} 截图已保存: ${r.path} (${formatBytes(r.bytes)})\n`));
      return;
    }
    case 'cookies': {
      if (!flags.url && !flags.domain) {
        throw new ArgumentError('cookies 需要指定作用范围: --url <url> 或 --domain <domain>');
      }
      const cookies = await page.cookies({ url: flags.url, domain: flags.domain });
      outputKi({ action: 'cookies', count: cookies.length, cookies }, (r) => {
        printTable(
          [
            { key: 'name', label: 'Name', max: 28 },
            { key: 'value', label: 'Value', max: 48 },
            { key: 'domain', label: 'Domain', max: 28 },
            { key: 'path', label: 'Path', max: 10 },
            { key: 'secure', label: 'Secure', max: 6 },
            { key: 'httpOnly', label: 'HttpOnly', max: 8 },
          ],
          r.cookies.map((c) => ({ ...c, value: String(c.value).length > 48 ? String(c.value).slice(0, 45) + '...' : c.value })),
        );
      });
      return;
    }
    case 'tabs': {
      const sub = rest[0] || 'list';
      if (sub === 'list') {
        const tabs = await page.tabs();
        outputKi({ action: 'tabs', op: 'list', tabs }, (r) => {
          printTable(
            [
              { key: 'index', label: '#', max: 4 },
              { key: 'active', label: '活跃', max: 4 },
              { key: 'title', label: '标题', max: 36 },
              { key: 'url', label: 'URL', max: 56 },
            ],
            r.tabs.map((t) => ({ index: t.index, active: t.active ? '*' : '', title: t.title || '', url: t.url || '' })),
          );
        });
        return;
      }
      if (sub === 'new') {
        const res = await page.newTab(rest[1]);
        outputKi({ ok: true, action: 'tabs', op: 'new', ...res.data, page: res.page }, (r) => process.stdout.write(`${color('green', '✓')} 已新建标签页${r.url ? ' ' + r.url : ''}\n`));
        return;
      }
      if (sub === 'select') {
        if (rest[1] === undefined) throw new ArgumentError('用法: wpro browser <session> tabs select <index>');
        const res = await page.selectTab(numFlag(rest[1], 0));
        outputKi({ ok: true, action: 'tabs', op: 'select', ...res.data, page: res.page }, (r) => process.stdout.write(`${color('green', '✓')} 已切换标签页 ${rest[1]}\n`));
        return;
      }
      if (sub === 'close') {
        const res = await page.closeTab(rest[1] !== undefined ? numFlag(rest[1], 0) : undefined);
        outputKi({ ok: true, action: 'tabs', op: 'close', ...res }, () => process.stdout.write(`${color('green', '✓')} 已关闭标签页\n`));
        return;
      }
      throw new UsageError(`未知 tabs 子命令: ${sub}（支持 list/new/select/close）`);
    }
    case 'frames': {
      const frames = await page.frames();
      outputKi({ action: 'frames', count: frames.length, frames }, (r) => {
        printTable(
          [
            { key: 'index', label: '#', max: 4 },
            { key: 'url', label: 'URL', max: 70 },
            { key: 'name', label: 'Name', max: 20 },
          ],
          r.frames.map((f, i) => ({ index: f.index ?? i, url: f.url || '', name: f.name || '' })),
        );
      });
      return;
    }
    case 'network': {
      const sub = rest[0];
      if (sub === 'start') {
        const res = await page.startNetworkCapture(rest[1] || '');
        outputKi({ ok: true, ...res }, () => process.stdout.write(`${color('green', '✓')} 已开始网络抓包${rest[1] ? '（pattern=' + rest[1] + '）' : ''}\n`));
        return;
      }
      if (sub === 'read') {
        const entries = await page.readNetworkCapture();
        outputKi({ action: 'network', count: entries.length, entries }, (r) => {
          printTable(
            [
              { key: 'method', label: '方法', max: 8 },
              { key: 'status', label: '状态', max: 6 },
              { key: 'url', label: 'URL', max: 90 },
            ],
            r.entries.map((e) => ({ method: e.method || '', status: e.status ?? e.responseStatus ?? '', url: e.url || '' })),
          );
        });
        return;
      }
      throw new UsageError('用法: wpro browser <session> network start [pattern] | network read');
    }
    case 'bind': {
      ensureHome();
      const data = await page.bind();
      const cfg = readJsonFile(configFile(), {});
      if (data?.session || session) {
        cfg.boundSession = session;
        cfg.boundAt = new Date().toISOString();
        writeJsonFile(configFile(), cfg);
      }
      outputKi({ ok: true, action: 'bind', ...data, page: page._page }, (r) => printKV([['绑定成功', r.url || ''], ['标题', r.title || ''], ['会话', r.session || session]]));
      return;
    }
    case 'close': {
      await page.closeWindow();
      const cfg = readJsonFile(configFile(), {});
      if (cfg.boundSession === session) {
        delete cfg.boundSession;
        writeJsonFile(configFile(), cfg);
      }
      outputKi({ ok: true, closed: true, session }, () => process.stdout.write(`${color('green', '✓')} 已关闭会话 ${session} 的标签页并释放占用\n`));
      return;
    }
    case 'dialog': {
      const accept = (rest[0] || 'accept') !== 'dismiss';
      const res = await page.dialog(accept, rest.slice(1).join(' ') || undefined);
      outputKi({ ok: true, action: 'dialog', accept, ...res }, () => process.stdout.write(`${color('green', '✓')} 已处理对话框（${accept ? 'accept' : 'dismiss'}）\n`));
      return;
    }
    case 'cdp': {
      if (!target) throw new ArgumentError('用法: wpro browser <session> cdp <Domain.method> [jsonParams]');
      let params = {};
      if (rest[1]) {
        try { params = JSON.parse(rest.slice(1).join(' ')); } catch (e) { throw new ArgumentError(`cdpParams 不是合法 JSON: ${e.message}`); }
      }
      const res = await page.cdp(target, params);
      outputKi({ ok: true, method: target, result: res }, (r) => process.stdout.write(JSON.stringify(r.result, null, 2) + '\n'));
      return;
    }
    default:
      throw new UsageError(`未知 browser 动作: ${action}\n运行 \`wpro browser --help\` 查看可用动作`);
  }
}

function summarizeTarget(t) {
  if (!t) return '(未知元素)';
  const tag = t.tag ? `<${t.tag}>` : '';
  const label = t.text || t.placeholder || t.ariaLabel || t.name || t.id || '';
  return label ? `${tag} "${String(label).slice(0, 40)}"` : tag || '(元素)';
}

function printFields(fields) {
  printTable(
    [
      { key: 'ref', label: '#', max: 4 },
      { key: 'tag', label: '类型', max: 16 },
      { key: 'label', label: '标签/名称', max: 26 },
      { key: 'placeholder', label: '占位符', max: 20 },
      { key: 'value', label: '当前值', max: 28 },
      { key: 'flags', label: '属性', max: 18 },
    ],
    (fields || []).map((f) => {
      const flags = [];
      if (f.required) flags.push('必填');
      if (f.disabled) flags.push('禁用');
      if (f.checked === true) flags.push('已选');
      if (f.options) flags.push(`${f.options.length}个选项`);
      return {
        ref: f.ref,
        tag: `${f.tag}${f.type ? '[' + f.type + ']' : ''}`,
        label: f.label || f.name || f.id || '',
        placeholder: f.placeholder || '',
        value: f.checked !== undefined && f.value === undefined ? (f.checked ? 'true' : 'false') : (f.value ?? ''),
        flags: flags.join(','),
      };
    }),
  );
  for (const f of fields || []) {
    if (f.options?.length) {
      const opts = f.options.slice(0, 12).map((o) => `${o.selected ? '*' : ''}${o.text}${o.value !== o.text ? `(${o.value})` : ''}`).join(' | ');
      process.stdout.write(color('gray', `    #${f.ref} 选项: ${opts}${f.options.length > 12 ? ' ...' : ''}\n`));
    }
  }
}

function collectFormData(flags) {
  let data = {};
  if (flags.file) {
    const raw = fs.readFileSync(path.resolve(String(flags.file)), 'utf8');
    try { data = { ...data, ...JSON.parse(raw) }; } catch (e) { throw new ArgumentError(`--file 不是合法 JSON: ${e.message}`); }
  }
  if (flags.data !== undefined) {
    const raw = Array.isArray(flags.data) ? flags.data.join('') : String(flags.data);
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { throw new ArgumentError(`--data 不是合法 JSON: ${e.message}（示例: --data '{"用户名":"alice"}'）`); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new ArgumentError('--data 必须是 JSON 对象');
    data = { ...data, ...parsed };
  }
  const fields = Array.isArray(flags.field) ? flags.field : flags.field !== undefined ? [flags.field] : [];
  for (const item of fields) {
    const s = String(item);
    const idx = s.indexOf('=');
    if (idx <= 0) throw new ArgumentError(`--field 格式应为 key=value，收到: ${s}`);
    const k = s.slice(0, idx).trim();
    let v = s.slice(idx + 1);
    if (v === 'true') v = true;
    else if (v === 'false') v = false;
    data[k] = v;
  }
  return data;
}

export async function runBrowser(argv, flags) {
  // 第一个参数可能是 action，也可能是 session 名（当它不是已知动作时）
  const KNOWN_ACTIONS = new Set([
    'open', 'goto', 'navigate', 'back', 'reload', 'url', 'title', 'state', 'find', 'eval',
    'click', 'dblclick', 'hover', 'focus', 'fill', 'type', 'press', 'clear', 'value',
    'select', 'check', 'uncheck', 'submit', 'forms', 'form', 'fill-form', 'clear-form', 'upload', 'upload-file',
    'drag', 'scroll', 'wait', 'extract', 'read', 'text', 'html', 'table', 'tables', 'links',
    'screenshot', 'cookies', 'tabs', 'frames', 'network', 'bind', 'close', 'dialog', 'cdp',
  ]);
  let args = [...argv];
  let session = flags.session || runtime.session || 'default';
  if (args.length && !KNOWN_ACTIONS.has(args[0]) && flags.session === undefined && runtime.session === undefined) {
    session = args.shift();
  }
  const action = args.shift();
  if (!action || action === 'help') {
    process.stdout.write(BROWSER_HELP);
    return;
  }
  await runAction(session, action, args, flags);
}

export { BROWSER_HELP };
