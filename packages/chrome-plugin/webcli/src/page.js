import fs from 'node:fs';
import path from 'node:path';
import { sendCommand, sendCommandFull } from './bridge.js';
import { BrowserCommandError, classifyBrowserError } from './errors.js';
import {
  STEALTH_JS,
  snapshotScript,
  findScript,
  locateScript,
  jsClickScript,
  fillScript,
  clearAndFocusScript,
  readValueScript,
  selectScript,
  checkScript,
  hoverScript,
  focusElementScript,
  submitScript,
  formsScript,
  fillFormScript,
  clearFormScript,
  tablesScript,
  linksScript,
  extractScript,
  htmlScript,
  textScript,
  scrollScript,
  markUploadTargetScript,
  unmarkUploadTargetScript,
  waitForConditionScript,
  settleScript,
} from './scripts.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KEY_DEFS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Esc: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  Up: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  Down: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  Left: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  Right: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  Home: { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 },
  End: { key: 'End', code: 'End', windowsVirtualKeyCode: 35 },
  PageUp: { key: 'PageUp', code: 'PageUp', windowsVirtualKeyCode: 33 },
  PageDown: { key: 'PageDown', code: 'PageDown', windowsVirtualKeyCode: 34 },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  ' ': { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
};

function keyDefFor(rawKey) {
  if (KEY_DEFS[rawKey]) return KEY_DEFS[rawKey];
  if (rawKey.length === 1) {
    const upper = rawKey.toUpperCase();
    const code = /[0-9]/.test(rawKey) ? `Digit${rawKey}` : /[a-zA-Z]/.test(rawKey) ? `Key${upper}` : rawKey;
    const vk = rawKey.toUpperCase().charCodeAt(0);
    return { key: rawKey, code, windowsVirtualKeyCode: vk, text: rawKey };
  }
  return { key: rawKey, code: rawKey, windowsVirtualKeyCode: 0 };
}

/**
 * Page：对当前浏览器会话页面的高层抽象。
 * 所有操作最终都转为 daemon 命令：
 *   exec (页面内 JS 求值) + navigate/tabs/cookies/screenshot/cdp/... (扩展原生能力)
 */
export class Page {
  constructor(session, opts = {}) {
    this.session = session;
    this.surface = opts.surface ?? 'browser'; // 'browser' | 'adapter'
    this.siteSession = opts.siteSession; // 'persistent' | 'ephemeral'
    this.idleTimeout = opts.idleTimeout;
    this.windowMode = opts.windowMode;
    this.contextId = opts.contextId;
    this._page = undefined;
    this._timeoutSec = opts.timeoutSec;
  }

  _sessionOpts() {
    return {
      session: this.session,
      surface: this.surface,
      ...(this.siteSession && { siteSession: this.siteSession }),
      ...(this.idleTimeout != null && { idleTimeout: this.idleTimeout }),
      ...(this.windowMode && { windowMode: this.windowMode }),
      ...(this.contextId && { contextId: this.contextId }),
    };
  }

  _cmdOpts() {
    return {
      ...this._sessionOpts(),
      ...(this._page !== undefined && { page: this._page }),
    };
  }

  async _send(action, params = {}) {
    return sendCommand(action, { ...this._cmdOpts(), ...params });
  }

  async _sendFull(action, params = {}) {
    return sendCommandFull(action, { ...this._cmdOpts(), ...params });
  }

  // ───────────────────────── 导航 ─────────────────────────
  async goto(url, options = {}) {
    if (!/^https?:\/\//i.test(url)) {
      throw new BrowserCommandError(`仅允许 http/https URL，收到: ${url}`, 'INVALID_URL');
    }
    let result;
    try {
      result = await this._sendFull('navigate', { url }, { timeoutSec: this._timeoutSec });
    } catch (err) {
      if (classifyBrowserError(err).kind === 'stale-page' && this._page !== undefined) {
        this._page = undefined;
        result = await this._sendFull('navigate', { url }, { timeoutSec: this._timeoutSec });
      } else {
        throw err;
      }
    }
    if (result.page) this._page = result.page;
    if (options.wait === false) return result.data ?? {};
    try {
      await this._send('exec', { code: STEALTH_JS });
    } catch {
      /* best-effort */
    }
    const settleMs = options.settleMs ?? 1200;
    try {
      await this._send('exec', { code: settleScript(settleMs, Math.min(350, settleMs)) });
    } catch (err) {
      if (classifyBrowserError(err).kind === 'target-navigation') {
        await sleep(450);
        try {
          await this._send('exec', { code: settleScript(settleMs, Math.min(350, settleMs)) });
        } catch {
          /* ignore settle failure */
        }
      }
    }
    return result.data ?? {};
  }

  async back() {
    await this.evaluate('history.back(); true');
    await sleep(500);
    await this.waitForLoad();
  }

  async reload() {
    await this.evaluate('location.reload(); true').catch(() => {});
    await sleep(500);
    await this.waitForLoad();
  }

  async waitForLoad({ settleMs = 1200 } = {}) {
    try {
      await this._send('exec', { code: settleScript(settleMs, 300) });
    } catch {
      /* ignore */
    }
  }

  // ───────────────────────── 求值 ─────────────────────────
  async evaluate(input, ...args) {
    let code;
    if (typeof input === 'function') {
      code = `(${input.toString()})(${args.map((a) => JSON.stringify(a === undefined ? null : a)).join(',')})`;
    } else {
      code = String(input);
    }
    return this._evalWithRetry(code);
  }

  async evaluateWithArgs(js, argsObj = {}) {
    const decls = Object.entries(argsObj)
      .map(([k, v]) => `const ${k} = ${JSON.stringify(v === undefined ? null : v)};`)
      .join('\n');
    return this._evalWithRetry(`${decls}\n${js}`);
  }

  async _evalWithRetry(code) {
    try {
      return await this._send('exec', { code });
    } catch (err) {
      const advice = classifyBrowserError(err);
      if (advice.kind !== 'target-navigation') throw err;
      await sleep(advice.delayMs);
      return this._send('exec', { code });
    }
  }

  async url() {
    return this.evaluate('location.href');
  }

  async title() {
    return this.evaluate('document.title');
  }

  // ───────────────────────── 观察 ─────────────────────────
  async state({ max = 120 } = {}) {
    return this.evaluate(snapshotScript(max));
  }

  async find(query, opts = {}) {
    return this.evaluate(findScript(query, opts));
  }

  async value(target) {
    const r = await this.evaluate(readValueScript(target));
    if (!r?.ok) throw new BrowserCommandError(r?.error || `无法读取 ${target}`, 'READ_VALUE_FAILED');
    return r.actual;
  }

  async getAttribute(target, attr) {
    return this.evaluateWithArgs(
      `(() => {
        const t = ${JSON.stringify(target)};
        let el = null;
        if (/^@?\\[?\\d+\\]?$/.test(String(t).trim())) el = document.querySelector('[data-wpro-ref="' + String(t).replace(/[^0-9]/g, '') + '"]');
        else { try { el = document.querySelector(t); } catch (e) {} }
        if (!el) return null;
        return el.getAttribute(${JSON.stringify(attr)});
      })()`,
      {},
    );
  }

  async forms({ index = null } = {}) {
    return this.evaluate(formsScript(index));
  }

  async fillForm(data, opts = {}) {
    const res = await this.evaluate(fillFormScript(data, opts));
    if (!res?.ok) throw new BrowserCommandError(res?.error || 'fill-form 失败', 'FILL_FORM_FAILED');
    return res;
  }

  async clearForm(opts = {}) {
    const res = await this.evaluate(clearFormScript(opts));
    if (!res?.ok) throw new BrowserCommandError(res?.error || 'clear-form 失败', 'CLEAR_FORM_FAILED');
    return res;
  }

  async submit(target = null) {
    const res = await this.evaluate(submitScript(target));
    if (!res?.ok) throw new BrowserCommandError(res?.error || `提交失败: ${target ?? '(默认表单)'}`, 'SUBMIT_FAILED');
    return res;
  }

  async tables(selector = null, index = null) {
    const res = await this.evaluate(tablesScript(selector, index));
    if (res?.error) throw new BrowserCommandError(res.error, 'TABLES_FAILED');
    return res?.tables ?? [];
  }

  async links(selector = null, limit = 100) {
    const res = await this.evaluate(linksScript(selector, limit));
    if (res?.error) throw new BrowserCommandError(res.error, 'LINKS_FAILED');
    return res;
  }

  async extract(opts = {}) {
    const res = await this.evaluate(extractScript(opts.selector ?? null));
    if (!res || res.notFound || res.error) {
      throw new BrowserCommandError(res?.error || '未找到可提取的内容', 'EXTRACT_FAILED');
    }
    if (opts.format === 'text') {
      return {
        url: res.url,
        title: res.title,
        description: res.description,
        total_chars: res.text_length,
        content: res.text,
      };
    }
    const md = res.markdown || '';
    const startReq = Math.max(0, Number(opts.start ?? 0) || 0);
    if (opts.full) {
      return {
        url: res.url,
        title: res.title,
        description: res.description,
        h1: res.h1,
        total_chars: md.length,
        start: 0,
        end: md.length,
        next_start_char: null,
        content: md,
      };
    }
    const chunkSize = Math.max(100, Math.min(200000, Number(opts.chunk ?? 20000) || 20000));
    if (startReq >= md.length) {
      return {
        url: res.url,
        title: res.title,
        description: res.description,
        h1: res.h1,
        total_chars: md.length,
        start: startReq,
        end: startReq,
        next_start_char: null,
        content: '',
      };
    }
    const hardEnd = Math.min(md.length, startReq + chunkSize);
    let end = hardEnd;
    if (hardEnd < md.length) {
      const windowSize = Math.max(1, Math.floor(chunkSize * 0.15));
      const windowStart = Math.max(startReq + 1, hardEnd - windowSize);
      const slice = md.slice(windowStart, hardEnd);
      const para = slice.lastIndexOf('\n\n');
      if (para >= 0) end = windowStart + para + 2;
      else {
        const line = slice.lastIndexOf('\n');
        if (line >= 0) end = windowStart + line + 1;
      }
    }
    return {
      url: res.url,
      title: res.title,
      description: res.description,
      h1: res.h1,
      total_chars: md.length,
      start: startReq,
      end,
      next_start_char: end < md.length ? end : null,
      content: md.slice(startReq, end),
    };
  }

  async html({ selector = null, maxLen = 200000 } = {}) {
    const res = await this.evaluate(htmlScript(selector, maxLen));
    if (res?.error) throw new BrowserCommandError(res.error, 'HTML_FAILED');
    return res;
  }

  async text({ selector = null, maxLen = 200000 } = {}) {
    const res = await this.evaluate(textScript(selector, maxLen));
    if (res?.error) throw new BrowserCommandError(res.error, 'TEXT_FAILED');
    return res;
  }

  // ───────────────────────── 交互 ─────────────────────────
  async click(target, opts = {}) {
    const loc = await this.evaluate(locateScript(target, opts));
    if (!loc?.ok) {
      throw new BrowserCommandError(loc?.error || `未找到目标: ${target}`, 'TARGET_NOT_FOUND');
    }
    let method = 'native';
    try {
      if (opts.js) throw new Error('force js click');
      await this._nativeClick(loc.center.x, loc.center.y, 1);
    } catch {
      const res = await this.evaluate(jsClickScript(target, opts));
      if (!res?.ok) throw new BrowserCommandError(res?.error || `点击失败: ${target}`, 'CLICK_FAILED');
      method = 'js';
    }
    return { clicked: true, target: loc.target, matches_n: loc.matches_n, method };
  }

  async _nativeClick(x, y, count = 1) {
    await this.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    for (let i = 1; i <= count; i++) {
      await this.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: i });
      await this.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: i });
    }
    await sleep(60);
  }

  async dblclick(target, opts = {}) {
    const loc = await this.evaluate(locateScript(target, opts));
    if (!loc?.ok) throw new BrowserCommandError(loc?.error || `未找到目标: ${target}`, 'TARGET_NOT_FOUND');
    let method = 'native';
    try {
      await this._nativeClick(loc.center.x, loc.center.y, 2);
    } catch {
      const res = await this.evaluate(jsClickScript(target, opts));
      if (!res?.ok) throw new BrowserCommandError(res?.error || `双击失败: ${target}`, 'CLICK_FAILED');
      method = 'js';
    }
    return { dblclicked: true, target: loc.target, matches_n: loc.matches_n, method };
  }

  async hover(target) {
    const res = await this.evaluate(hoverScript(target));
    if (!res?.ok) throw new BrowserCommandError(res?.error || `未找到目标: ${target}`, 'TARGET_NOT_FOUND');
    if (res.center) {
      try {
        await this.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: res.center.x, y: res.center.y, button: 'none', buttons: 0 });
      } catch {
        /* JS events already dispatched */
      }
    }
    return { hovered: true, target: res.target, matches_n: res.matches_n };
  }

  async focus(target) {
    const res = await this.evaluate(focusElementScript(target));
    if (!res?.ok) throw new BrowserCommandError(res?.error || `未找到目标: ${target}`, 'TARGET_NOT_FOUND');
    return { focused: res.focused, target: res.target };
  }

  async fill(target, value, opts = {}) {
    const res = await this.evaluate(fillScript(target, String(value ?? ''), opts));
    if (!res?.ok) throw new BrowserCommandError(res?.error || `填充失败: ${target}`, 'FILL_FAILED');
    return res;
  }

  async type(target, text, opts = {}) {
    const focusRes = await this.evaluate(clearAndFocusScript(target, opts));
    if (!focusRes?.ok) throw new BrowserCommandError(focusRes?.error || `无法聚焦目标: ${target}`, 'TYPE_FAILED');
    let method = 'insert-text';
    try {
      await this._send('insert-text', { text });
      await sleep(80);
      const read = await this.evaluate(readValueScript(target));
      if (!read?.ok) throw new Error(read?.error || 'read failed');
      if (!String(read.actual).includes(String(text))) throw new Error('insert-text verification mismatch');
      return { typed: true, target: focusRes.target, text: String(text).slice(0, 500), actual: String(read.actual).slice(0, 500), method };
    } catch {
      // 回退到 JS 原生 setter（对不响应 Input.insertText 的富文本/组件更稳）
      const fillRes = await this.evaluate(fillScript(target, String(text ?? ''), { ...opts, looseCompare: true }));
      if (!fillRes?.ok) throw new BrowserCommandError(fillRes?.error || `输入失败: ${target}`, 'TYPE_FAILED');
      method = 'setValue';
      return { typed: true, target: fillRes.target, text: String(text).slice(0, 500), actual: String(fillRes.actual ?? '').slice(0, 500), method };
    }
  }

  async select(target, option) {
    const res = await this.evaluate(selectScript(target, option));
    if (!res?.ok) throw new BrowserCommandError(res?.error || `选择失败: ${target}`, 'SELECT_FAILED');
    return res;
  }

  async check(target, want = true) {
    const res = await this.evaluate(checkScript(target, want));
    if (!res?.ok) throw new BrowserCommandError(res?.error || `操作失败: ${target}`, 'CHECK_FAILED');
    return res;
  }

  async scroll(direction = 'down', amount = 500) {
    return this.evaluate(scrollScript(direction, amount));
  }

  async pressKey(rawKey) {
    const parts = String(rawKey).split('+').map((p) => p.trim()).filter(Boolean);
    const main = parts.pop() || rawKey;
    let modifiers = 0;
    for (const m of parts.map((x) => x.toLowerCase())) {
      if (m === 'alt' || m === 'option') modifiers |= 1;
      else if (m === 'ctrl' || m === 'control') modifiers |= 2;
      else if (m === 'meta' || m === 'cmd' || m === 'command') modifiers |= 4;
      else if (m === 'shift') modifiers |= 8;
    }
    const def = keyDefFor(main);
    const base = {
      key: def.key,
      code: def.code,
      windowsVirtualKeyCode: def.windowsVirtualKeyCode,
      nativeVirtualKeyCode: def.windowsVirtualKeyCode,
      modifiers,
    };
    if (def.text && !parts.length) {
      await this.cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: def.text, unmodifiedText: def.text });
      await this.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    } else {
      await this.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
      await this.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    }
    return { pressed: rawKey };
  }

  async upload(target, files) {
    const absFiles = files.map((f) => path.resolve(f));
    for (const f of absFiles) {
      if (!fs.existsSync(f)) throw new BrowserCommandError(`文件不存在: ${f}`, 'FILE_NOT_FOUND');
    }
    const token = `wpro_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const marked = await this.evaluate(markUploadTargetScript(target, token));
    if (!marked?.ok) throw new BrowserCommandError(marked?.error || `未找到上传控件: ${target}`, 'UPLOAD_TARGET_NOT_FOUND');
    try {
      const res = await this._send('set-file-input', { files: absFiles, selector: `[data-wpro-upload="${token}"]` });
      await sleep(100);
      return { uploaded: true, files: absFiles, count: res?.count ?? absFiles.length, target: marked.target };
    } finally {
      await this.evaluate(unmarkUploadTargetScript(token)).catch(() => {});
    }
  }

  /** 拖拽：从 from 元素拖到 to 元素（原生鼠标事件，带中间移动步骤以触发 HTML5 drag 逻辑） */
  async drag(from, to, opts = {}) {
    const a = await this.evaluate(locateScript(from, opts));
    if (!a?.ok) throw new BrowserCommandError(a?.error || `未找到拖拽起点: ${from}`, 'DRAG_TARGET_NOT_FOUND');
    const b = await this.evaluate(locateScript(to, opts));
    if (!b?.ok) throw new BrowserCommandError(b?.error || `未找到拖拽终点: ${to}`, 'DRAG_TARGET_NOT_FOUND');
    const sx = a.center.x;
    const sy = a.center.y;
    const ex = b.center.x;
    const ey = b.center.y;
    let method = 'native';
    try {
      await this.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y: sy, button: 'none', buttons: 0 });
      await this.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', buttons: 1, clickCount: 1 });
      const steps = Math.max(5, Number(opts.steps) || 12);
      for (let i = 1; i <= steps; i++) {
        const x = sx + ((ex - sx) * i) / steps;
        const y = sy + ((ey - sy) * i) / steps;
        await this.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
        await sleep(25);
      }
      await this.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: ex, y: ey, button: 'left', buttons: 0, clickCount: 1 });
      await sleep(120);
    } catch {
      method = 'js';
      // 回退：派发 HTML5 拖拽事件
      const jsRes = await this._send('exec', {
        code: `(async () => {
          const sx = ${JSON.stringify(sx)}, sy = ${JSON.stringify(sy)}, ex = ${JSON.stringify(ex)}, ey = ${JSON.stringify(ey)};
          const start = document.elementFromPoint(sx, sy);
          const end = document.elementFromPoint(ex, ey);
          if (!start || !end) return { ok: false, error: 'elementFromPoint 未找到元素' };
          const dt = new DataTransfer();
          const fire = (el, type, x, y) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y }));
          fire(start, 'dragstart', sx, sy);
          fire(start, 'drag', sx + 1, sy + 1);
          fire(end, 'dragenter', ex, ey);
          fire(end, 'dragover', ex, ey);
          fire(end, 'drop', ex, ey);
          fire(start, 'dragend', ex, ey);
          return { ok: true };
        })()`,
      });
      if (jsRes && jsRes.ok === false) throw new BrowserCommandError(jsRes.error || '拖拽失败', 'DRAG_FAILED');
    }
    return {
      dragged: true,
      from: { target: a.target, center: a.center },
      to: { target: b.target, center: b.center },
      method,
    };
  }

  // ───────────────────────── 等待 ─────────────────────────
  async wait(opts = {}) {
    if (opts.time !== undefined) {
      const ms = Math.max(0, Number(opts.time) * 1000 || 0);
      await sleep(ms);
      return { waited: true, ms };
    }
    if (opts.download !== undefined) {
      return this.waitForDownload(String(opts.download === true ? '' : opts.download), Number(opts.timeoutMs ?? 30000));
    }
    if (opts.selector !== undefined) {
      return this.evaluate(waitForConditionScript('selector', opts.selector, opts.timeoutMs ?? 10000));
    }
    if (opts.text !== undefined) {
      return this.evaluate(waitForConditionScript('text', opts.text, opts.timeoutMs ?? 10000));
    }
    if (opts.fn !== undefined) {
      return this.evaluate(waitForConditionScript('fn', opts.fn, opts.timeoutMs ?? 10000));
    }
    if (opts.url !== undefined) {
      let v = opts.url;
      const m = typeof v === 'string' && v.match(/^\/(.+)\/([a-z]*)$/i);
      if (m) v = { pattern: m[1], flags: m[2] };
      return this.evaluate(waitForConditionScript('url', v, opts.timeoutMs ?? 10000));
    }
    throw new BrowserCommandError('wait 需要指定 selector / text / time / url / fn / download 之一', 'WAIT_ARG_REQUIRED');
  }

  // ───────────────────────── 扩展原生能力 ─────────────────────────
  async screenshot(options = {}) {
    const base64 = await this._send('screenshot', {
      format: options.format,
      quality: options.quality,
      fullPage: options.fullPage,
      width: options.width,
      height: options.height,
    });
    if (options.path) {
      const out = path.resolve(options.path);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, Buffer.from(base64, 'base64'));
      return { path: out, bytes: Buffer.byteLength(base64, 'base64') };
    }
    return { base64 };
  }

  async cookies({ url, domain } = {}) {
    const result = await this._send('cookies', {
      ...(url && { url }),
      ...(domain && { domain }),
    });
    return Array.isArray(result) ? result : [];
  }

  async startNetworkCapture(pattern = '') {
    return this._send('network-capture-start', { pattern });
  }

  async readNetworkCapture() {
    const result = await this._send('network-capture-read');
    return Array.isArray(result) ? result : [];
  }

  async waitForDownload(pattern = '', timeoutMs = 30000) {
    return sendCommand('wait-download', { pattern, timeoutMs, ...this._cmdOpts() });
  }

  async tabs() {
    const result = await this._send('tabs', { op: 'list' });
    return Array.isArray(result) ? result : [];
  }

  async newTab(url) {
    const result = await this._sendFull('tabs', { op: 'new', ...(url && { url }) });
    if (result.page) this._page = result.page;
    return result;
  }

  async selectTab(target) {
    const params = typeof target === 'number' ? { index: target } : { page: target };
    const result = await this._sendFull('tabs', { op: 'select', ...params });
    if (result.page) this._page = result.page;
    return result;
  }

  async closeTab(target) {
    const params = {};
    if (typeof target === 'number') params.index = target;
    else if (typeof target === 'string') params.page = target;
    else if (this._page !== undefined) params.page = this._page;
    const result = await this._send('tabs', { op: 'close', ...params });
    this._page = undefined;
    return result;
  }

  async bind() {
    const result = await this._sendFull('bind', {});
    if (result.page) this._page = result.page;
    return result.data;
  }

  async frames() {
    const result = await this._send('frames', {});
    return Array.isArray(result) ? result : [];
  }

  async cdp(method, params = {}) {
    return this._send('cdp', { cdpMethod: method, cdpParams: params });
  }

  async dialog(accept = true, promptText) {
    return this.cdp('Page.handleJavaScriptDialog', {
      accept,
      ...(promptText !== undefined && promptText !== null ? { promptText: String(promptText) } : {}),
    });
  }

  async closeWindow() {
    try {
      await sendCommand('close-window', { ...this._sessionOpts() }, { timeoutSec: 20 });
    } finally {
      this._page = undefined;
    }
  }
}
