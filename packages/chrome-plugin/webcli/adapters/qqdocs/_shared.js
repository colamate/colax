import path from 'node:path';
import { HOME_DIR, readJsonFile, writeJsonFile, ensureHome } from '../../src/config.js';
import { ArgumentError, AuthRequiredError, CommandExecutionError } from '../../src/errors.js';

export const DOC_TYPES = ['doc', 'sheet', 'slide', 'form', 'smartsheet', 'pdf', 'aio', 'board', 'mind', 'flowchart', 'folder'];

function lastDocFile() {
  return path.join(HOME_DIR, 'qqdocs-last.json');
}

export function saveLastDoc(info) {
  ensureHome();
  writeJsonFile(lastDocFile(), { ...info, savedAt: new Date().toISOString() });
}

export function readLastDoc() {
  return readJsonFile(lastDocFile(), null);
}

/** 解析文档目标：完整 URL / docs.qq.com/... / 纯文档 ID */
export function parseDocTarget(input, defaultType = 'doc') {
  const raw = String(input ?? '').trim();
  const type = DOC_TYPES.includes(defaultType) ? defaultType : 'doc';
  if (!raw) return { url: '', type, id: '' };
  let candidate = raw;
  if (/^docs\.qq\.com\//i.test(candidate)) candidate = 'https://' + candidate;
  if (/^https?:\/\//i.test(candidate)) {
    let u;
    try { u = new URL(candidate); } catch { throw new ArgumentError(`无效的 URL: ${raw}`); }
    if (!/(^|\.)docs\.qq\.com$/i.test(u.hostname)) throw new ArgumentError(`不是腾讯文档链接: ${raw}`);
    const m = u.pathname.match(/^\/([a-zA-Z]+)\/([A-Za-z0-9_-]+)/);
    return { url: u.href, type: m && DOC_TYPES.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : type, id: m ? m[2] : '' };
  }
  // 纯 ID
  if (/^[A-Za-z0-9_-]{8,}$/.test(raw)) {
    return { url: `https://docs.qq.com/${type}/${raw}`, type, id: raw };
  }
  throw new ArgumentError(`无法识别的腾讯文档目标: ${raw}（应为 docs.qq.com 链接、文档 ID 或完整 URL）`);
}

export function docInfoFromUrl(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/^\/([a-zA-Z]+)\/([A-Za-z0-9_-]+)/);
    return {
      url: u.href,
      type: m && DOC_TYPES.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : 'doc',
      id: m ? m[2] : '',
    };
  } catch {
    return { url, type: 'doc', id: '' };
  }
}

const LOGIN_STATE_JS = `(() => {
  const href = location.href || '';
  const body = String(document.body ? document.body.innerText : '').slice(0, 4000);
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const isVisible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
  };
  const loginUrl = /docs\\.qq\\.com\\/(?:login|account|passport)|account\\.qq\\.com|\\/login\\b|\\/passport\\b/i.test(href);
  const accountSel = '[class*="desktop-identity-account-trigger"], [class*="desktop-identity-account-cell"]';
  let accountName = '';
  for (const el of document.querySelectorAll(accountSel)) {
    if (!isVisible(el)) continue;
    const t = norm(el.innerText || '');
    if (t && !/^(?:登录|立即登录|Log ?in|Sign ?in|Log in now|Login)$/i.test(t)) { accountName = t; break; }
  }
  const hasAccount = !!accountName;
  const hasDocList = !!document.querySelector('li[class*="desktop-list-item"], [class*="desktop-list-view-inner"], [class*="list-col-title"]');
  const editorSel = '[contenteditable="true"], .ql-editor, .ProseMirror, .melo-editor, [class*="editor-container"], [class*="doc-editor"], [class*="sheet-container"], [class*="slide-canvas"]';
  const hasEditor = !!document.querySelector(editorSel);
  const hasLoginGateway = Array.from(document.querySelectorAll('button, a, [role="button"], div, span')).some((el) => {
    if (!isVisible(el) || el.children.length > 2) return false;
    if (el.closest('[class*="desktop-identity-account"], [class*="desktop-identity-source"]')) return false;
    const t = norm(el.innerText || '');
    if (!t || t.length > 30) return false;
    return /^(?:登录|立即登录|登录后查看|登录后即可|请先登录|请登录后|扫码登录|微信登录|QQ登录|手机号登录|Log in now|Login now|Please login|Please log in|Sign in now|Sign in)$/i.test(t);
  });
  const textWall = /请先登录|请登录后|登录后查看|登录后即可|登录查看文档|登录并使用|Please login|Please log in|Sign in to (?:view|continue|edit)|Login to (?:view|continue|edit)/i.test(body);
  const loginWall = loginUrl || (!hasAccount && !hasDocList && !hasEditor && (hasLoginGateway || textWall));
  return { url: href, title: document.title || '', loginWall, hasAccount, accountName, hasDocList, hasEditor, hasLoginGateway, loginUrl, bodyHead: body.slice(0, 200) };
})()`;

export async function detectLoginState(page) {
  try {
    return await page.evaluate(LOGIN_STATE_JS);
  } catch {
    return { url: '', title: '', loginWall: false };
  }
}

export async function assertLoggedIn(page) {
  const st = await detectLoginState(page);
  if (st.loginWall) {
    throw new AuthRequiredError(
      'docs.qq.com',
      '腾讯文档需要登录：当前浏览器未登录或登录态已失效',
      '在浏览器中打开 https://docs.qq.com/desktop/ 使用 QQ 或微信扫码登录后重试（适配器标签页在 "WebCLI Adapter" 标签组中）',
    );
  }
  return st;
}

const WAIT_DOC_JS = (timeoutMs) => `
  new Promise((resolve) => {
    const deadline = Date.now() + ${Number(timeoutMs) || 12000};
    const contentSel = [
      '[contenteditable="true"]', '.ql-editor', '.ProseMirror', '.melo-editor',
      '[class*="editor-container"]', '[class*="doc-editor"]', '[class*="doc-content"]',
      '[class*="sheet-container"]', '[class*="sheet-main"]', '[class*="grid-container"]',
      '[class*="slide-canvas"]', '.presentation', '[class*="slide-editor"]',
      '[class*="form-edit"]', 'iframe[src*="docs.qq.com"]',
    ].join(', ');
    const check = () => {
      const href = location.href || '';
      const body = String(document.body ? document.body.innerText : '');
      const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
      const visible = (el) => {
        if (!el || !el.getBoundingClientRect) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const st = getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
      };
      if (/docs\\.qq\\.com\\/(?:login|account|passport)|account\\.qq\\.com/i.test(href)) return 'login';
      if (/文档不存在|文档已被删除|已被删除|没有权限|无访问权限|无权限访问|链接已失效|分享已过期|已被取消分享|Document does not exist|does not exist|Document not found|has been deleted|No permission|Permission denied|Access denied|link (?:has )?expired|Share (?:has )?expired|You do not have permission/i.test(body.slice(0, 3000))) return 'denied';
      if (document.querySelector(contentSel)) return 'content';
      if (document.querySelector('li[class*="desktop-list-item"], [class*="desktop-list-view-inner"]')) return 'content';
      const accountTrigger = document.querySelector('[class*="desktop-identity-account-trigger"], [class*="desktop-identity-account-cell"]');
      const hasAccount = !!accountTrigger && visible(accountTrigger) && !!norm(accountTrigger.innerText);
      const gateway = Array.from(document.querySelectorAll('button, a, [role="button"], div, span')).some((el) => {
        if (!visible(el) || el.children.length > 2) return false;
        if (el.closest('[class*="desktop-identity-account"], [class*="desktop-identity-source"]')) return false;
        const t = norm(el.innerText || '');
        if (!t || t.length > 30) return false;
        return /^(?:登录|立即登录|登录后查看|登录后即可|请先登录|请登录后|扫码登录|微信登录|QQ登录|手机号登录|Log in now|Login now|Please login|Please log in|Sign in now|Sign in)$/i.test(t);
      });
      if (gateway) return 'login';
      if (/请先登录|请登录后|登录后查看|登录后即可|登录查看文档|登录并使用|Please login|Please log in|Sign in to (?:view|continue|edit)|Login to (?:view|continue|edit)/i.test(body.slice(0, 3000)) && !hasAccount) return 'login';
      if (body.replace(/\\s+/g, '').length > 350) return 'content';
      return null;
    };
    const first = check();
    if (first) return resolve({ status: first, url: location.href, title: document.title || '' });
    const timer = setInterval(() => {
      const r = check();
      if (r) { clearInterval(timer); return resolve({ status: r, url: location.href, title: document.title || '' }); }
      if (Date.now() > deadline) { clearInterval(timer); return resolve({ status: 'timeout', url: location.href, title: document.title || '' }); }
    }, 250);
  })
`;

export async function waitForDoc(page, { timeoutMs = 12000 } = {}) {
  let res;
  try {
    res = await page.evaluate(WAIT_DOC_JS(timeoutMs));
  } catch (err) {
    // 导航过程中执行上下文切换：稍等重试
    await page.wait({ time: 0.6 }).catch(() => {});
    res = await page.evaluate(WAIT_DOC_JS(timeoutMs));
  }
  if (res?.status === 'login') {
    throw new AuthRequiredError(
      'docs.qq.com',
      '腾讯文档需要登录：当前浏览器未登录或登录态已失效',
      '在浏览器中打开 https://docs.qq.com/desktop/ 使用 QQ 或微信扫码登录后重试',
    );
  }
  if (res?.status === 'denied') {
    const body = await page.evaluate(`(document.body?.innerText || '').slice(0, 300)`).catch(() => '');
    throw new CommandExecutionError(
      `腾讯文档无法访问：${String(body || '文档不存在、已删除或无权限').replace(/\s+/g, ' ').trim()}`,
      '确认链接有效且当前登录账号有访问权限',
    );
  }
  return res;
}

const GET_TITLE_JS = `(() => {
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const sel = [
    'input[class*="doc-title"]', '[class*="doc-title"] input', '[class*="title-input"] input',
    '.doc-title', '[class*="doc-title"]', '[class*="header-title"]', '[class*="header"] h1',
    '[class*="title-container"]', '[class*="doc-name"]',
  ];
  for (const s of sel) {
    const el = document.querySelector(s);
    if (!el) continue;
    const t = clean(el.value !== undefined && el.value !== '' ? el.value : (el.innerText || el.textContent || ''));
    if (t && t.length <= 200) return t;
  }
  return '';
})()`;

export async function getDocTitle(page) {
  let t = '';
  try { t = await page.evaluate(GET_TITLE_JS); } catch { /* ignore */ }
  if (t) return t;
  const pageTitle = await page.title().catch(() => '');
  return String(pageTitle || '').replace(/\s*[-–—|_]\s*腾讯文档.*$/,'').trim();
}

const EXTRACT_DOC_JS = `(() => {
  const clean = (s) => String(s || '').replace(/[ \\t]+/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim();
  const isVisible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  const candidates = [];
  const seen = new Set();
  const consider = (el, bonus) => {
    if (!el || seen.has(el) || !isVisible(el)) return;
    seen.add(el);
    const text = clean(el.innerText || el.textContent || '');
    if (!text) return;
    candidates.push({ el, len: text.length + (bonus || 0), textLen: text.length });
  };
  for (const el of document.querySelectorAll('[contenteditable="true"], .ql-editor, .ProseMirror, .melo-editor')) consider(el, 2000);
  for (const el of document.querySelectorAll('[class*="editor-content"], [class*="doc-content"], [class*="editor-container"], [class*="doc-editor"], [class*="doc-page"], [class*="page-container"], [class*="editor-body"]')) consider(el, 500);
  // 表格/幻灯片等兜底
  let root = null;
  if (candidates.length) {
    candidates.sort((a, b) => b.len - a.len);
    root = candidates[0].el;
  } else {
    for (const sel of ['main', '[class*="content-container"]', '[class*="doc-container"]', '[class*="workspace"]', 'article']) {
      const el = document.querySelector(sel);
      if (el && isVisible(el) && clean(el.innerText || '').length > 20) { root = el; break; }
    }
  }
  if (!root) {
    root = document.body || document.documentElement;
  }
  const clone = root.cloneNode(true);
  const noise = 'script,style,noscript,template,svg,canvas,iframe,[class*="toolbar"], [class*="menu-bar"], [class*="header-bar"], [class*="side-bar"], [class*="sidebar"], [aria-hidden="true"], [hidden]';
  try { clone.querySelectorAll(noise).forEach((n) => n.remove()); } catch (e) {}
  const abs = (u) => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
  const children = (n) => Array.from(n.childNodes || []).map((c) => md(c)).join('');
  function md(node) {
    if (node.nodeType === 3) return String(node.nodeValue || '');
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\\n';
    if (tag === 'hr') return '\\n\\n---\\n\\n';
    if (/^(script|style|noscript|svg|canvas|iframe)$/.test(tag)) return '';
    if (/^h[1-6]$/.test(tag)) { const t = clean(children(node)); return t ? '\\n\\n' + '#'.repeat(Number(tag[1])) + ' ' + t + '\\n\\n' : ''; }
    if (tag === 'p') { const t = children(node).trim(); return t ? '\\n\\n' + t + '\\n\\n' : ''; }
    if (tag === 'a') { const t = clean(children(node)); const href = node.getAttribute('href'); return href && !/^(javascript|#)/i.test(href) && t ? '[' + t + '](' + abs(href) + ')' : t; }
    if (tag === 'img') { const alt = node.getAttribute('alt') || ''; const src = node.getAttribute('src') || ''; return src && !src.startsWith('data:') ? '![' + alt + '](' + abs(src) + ')' : ''; }
    if (tag === 'strong' || tag === 'b') { const t = clean(children(node)); return t ? '**' + t + '**' : ''; }
    if (tag === 'em' || tag === 'i') { const t = clean(children(node)); return t ? '*' + t + '*' : ''; }
    if (tag === 'li') { const t = clean(children(node)); return t ? '- ' + t + '\\n' : ''; }
    if (tag === 'ul' || tag === 'ol') { return '\\n' + children(node) + '\\n'; }
    if (tag === 'tr') {
      const cells = Array.from(node.querySelectorAll('th,td')).map((c) => clean(children(c)).replace(/\\|/g, '\\\\|'));
      return cells.length ? '| ' + cells.join(' | ') + ' |\\n' : '';
    }
    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr')).map((tr) => Array.from(tr.querySelectorAll('th,td')).map((c) => clean(c.innerText || c.textContent || '').replace(/\\|/g, '\\\\|')));
      const nonEmpty = rows.filter((r) => r.some((c) => c));
      if (!nonEmpty.length) return '';
      const width = Math.max.apply(null, nonEmpty.map((r) => r.length));
      const pad = (r) => { const c = r.slice(); while (c.length < width) c.push(''); return c; };
      const lines = ['| ' + pad(nonEmpty[0]).join(' | ') + ' |', '| ' + pad(nonEmpty[0]).map(() => '---').join(' | ') + ' |'];
      for (const r of nonEmpty.slice(1)) lines.push('| ' + pad(r).join(' | ') + ' |');
      return '\\n\\n' + lines.join('\\n') + '\\n\\n';
    }
    if (['div', 'section', 'article', 'blockquote', 'pre', 'figure', 'figcaption', 'dt', 'dd'].includes(tag)) {
      const inner = children(node);
      if (!inner.trim()) return '';
      return /\\n/.test(inner.trim()) ? '\\n' + inner + '\\n' : inner + '\\n';
    }
    return children(node);
  }
  let markdown = '';
  try { markdown = md(clone); } catch (e) {}
  markdown = markdown.replace(/[ \\t]+\\n/g, '\\n').replace(/\\n{3,}/g, '\\n\\n').trim();
  const text = clean(root.innerText || root.textContent || '');
  // 表格提取（电子表格 / 文档内表格）
  const tables = [];
  const seenT = new Set();
  for (const t of document.querySelectorAll('table')) {
    if (seenT.has(t) || !isVisible(t)) continue;
    seenT.add(t);
    const rowEls = Array.from(t.querySelectorAll('tr')).filter(isVisible);
    const grid = rowEls.map((r) => Array.from(r.querySelectorAll('th,td')).map((c) => clean(c.innerText || c.textContent || '')));
    const nonEmpty = grid.filter((r) => r.some((c) => c));
    if (nonEmpty.length < 2 && !nonEmpty.some((r) => r.length > 1)) continue;
    const width = Math.max.apply(null, nonEmpty.map((r) => r.length));
    const pad = (r) => { const c = r.slice(); while (c.length < width) c.push(''); return c; };
    const headers = pad(nonEmpty[0]).map((h, i) => h || 'col' + (i + 1));
    tables.push({ headers, rows: nonEmpty.slice(1).map((r) => pad(r)) });
    if (tables.length >= 5) break;
  }
  const editable = !!root.isContentEditable || root.getAttribute('contenteditable') === 'true';
  return {
    url: location.href,
    title: document.title || '',
    text,
    markdown,
    text_length: text.length,
    editable,
    tables,
    hasContentEditable: !!document.querySelector('[contenteditable="true"], .ql-editor, .ProseMirror, .melo-editor'),
  };
})()`;

export async function extractDocContent(page) {
  return page.evaluate(EXTRACT_DOC_JS);
}

const IS_CANVAS_DOC_JS = `(() => {
  const href = location.href || '';
  // 新版腾讯文档在线文档使用 canvas 渲染（melo-page-* / melo-doc-view）
  if (document.querySelector('.melo-doc-view, .melo-page-container-view, canvas.melo-page-main-view, [class*="melo-page-canvas"]')) return true;
  // 电子表格使用 canvas 网格（.excel-container > canvas）
  if (document.querySelector('.excel-container canvas') && /\\/sheet\\//.test(href)) return true;
  const body = String(document.body ? document.body.innerText : '');
  return /\\/doc\\//.test(href) && /\\d+\\s*个字/.test(body) && !document.querySelector('[contenteditable="true"]:not(#melo-hidden-editor)');
})()`;

export async function isCanvasDoc(page) {
  try { return !!(await page.evaluate(IS_CANVAS_DOC_JS)); } catch { return false; }
}

/**
 * 通过「全选 → 复制 → 粘贴到临时 textarea」读取 canvas 渲染文档的正文。
 * 腾讯文档新版编辑器将正文画在 canvas 上，DOM 中无可读文本，只能借助系统剪贴板。
 * 结束后尽量恢复用户原有剪贴板文本。
 */
export async function extractDocContentViaClipboard(page) {
  const isMac = process.platform === 'darwin';
  const mod = isMac ? 4 : 2; // Meta on macOS, Ctrl elsewhere
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const keyDown = async (key, code, vk, commands) => {
    await page.cdp('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: 0,
      modifiers: mod,
      ...(commands ? { commands } : {}),
    });
    await page.cdp('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: 0,
      modifiers: mod,
    });
  };

  const SINK_ID = '__wpro_clip_sink';
  const makeSink = async () => {
    await page.evaluate(`(() => {
      let ta = document.getElementById('${SINK_ID}');
      if (!ta) {
        ta = document.createElement('textarea');
        ta.id = '${SINK_ID}';
        ta.setAttribute('aria-hidden', 'true');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;opacity:0;pointer-events:none';
        (document.body || document.documentElement).appendChild(ta);
      }
      ta.value = '';
      ta.focus();
      return { ok: true };
    })()`);
  };
  const readSink = async () => page.evaluate(`(() => { const ta = document.getElementById('${SINK_ID}'); return ta ? String(ta.value || '') : ''; })()`);
  const removeSink = async () => {
    await page.evaluate(`(() => { const ta = document.getElementById('${SINK_ID}'); if (ta) ta.remove(); return true; })()`).catch(() => {});
  };

  let oldClipboard = '';
  let extracted = '';
  let modeInfo = { mode: 'doc' };
  try {
    // 0. 后台/最小化标签页中浏览器会阻止复制粘贴；必要时先切到前台
    try {
      const st = await page.evaluate('({ focus: document.hasFocus(), vis: document.visibilityState })');
      if (!st?.focus || st?.vis === 'hidden') {
        page.windowMode = 'foreground';
        await page._send('exec', { code: '1', windowMode: 'foreground' });
        await sleep(400);
        await page.evaluate('window.focus && window.focus()').catch(() => {});
        await sleep(150);
      }
    } catch { /* ignore */ }

    // 1. 先尽量保存用户原有剪贴板文本
    try {
      await makeSink();
      await keyDown('v', 'KeyV', 86, ['paste']);
      await sleep(180);
      oldClipboard = await readSink();
    } catch { /* ignore */ }

    // 2. 聚焦文档/表格编辑区，全选并复制
    modeInfo = await page.evaluate(`(() => {
      const href = location.href || '';
      const sheetCanvas = document.querySelector('.excel-container canvas:not([width="0"]), .excel-container canvas');
      const isSheet = /\\/sheet\\//.test(href) || !!sheetCanvas;
      if (isSheet) {
        const target = sheetCanvas ? sheetCanvas.getBoundingClientRect() : null;
        return { mode: 'sheet', x: target ? Math.round(target.x + Math.min(200, target.width / 2)) : 300, y: target ? Math.round(target.y + Math.min(150, target.height / 2)) : 300 };
      }
      const ed = document.querySelector('#melo-hidden-editor, .melo-doc-view [contenteditable="true"], [contenteditable="true"]');
      if (ed && typeof ed.focus === 'function') { try { ed.focus(); } catch (e) {} }
      const pageEl = document.querySelector('.melo-page-container-view, .melo-page-main-view, .melo-doc-view');
      if (pageEl) {
        const r = pageEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          const vx = Math.max(4, Math.min(window.innerWidth - 8, r.x + Math.min(r.width / 2, 200)));
          const vy = Math.max(4, Math.min(window.innerHeight - 8, r.y + Math.min(120, Math.max(20, r.height / 4))));
          return { mode: 'doc', x: Math.round(vx), y: Math.round(vy) };
        }
      }
      return { mode: 'doc' };
    })()`);
    if (modeInfo?.mode === 'sheet' || (modeInfo?.mode === 'doc' && Number.isFinite(modeInfo.x))) {
      await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: modeInfo.x, y: modeInfo.y, button: 'none', buttons: 0 });
      await page.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: modeInfo.x, y: modeInfo.y, button: 'left', buttons: 1, clickCount: 1 });
      await page.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: modeInfo.x, y: modeInfo.y, button: 'left', buttons: 0, clickCount: 1 });
      await sleep(150);
      if (modeInfo.mode === 'doc') {
        await page.evaluate(`(() => {
          const ed = document.querySelector('#melo-hidden-editor, .melo-doc-view [contenteditable="true"], [contenteditable="true"]');
          if (ed && typeof ed.focus === 'function') { try { ed.focus(); } catch (e) {} }
          return true;
        })()`);
        await sleep(80);
      }
    }
    await keyDown('a', 'KeyA', 65, ['selectAll']);
    await sleep(250);
    await keyDown('c', 'KeyC', 67, ['copy']);
    await sleep(350);

    // 3. 粘贴到临时 textarea 读取纯文本
    await makeSink();
    await keyDown('v', 'KeyV', 86, ['paste']);
    await sleep(350);
    extracted = await readSink();
  } finally {
    // 4. 恢复原剪贴板（best-effort）
    if (oldClipboard) {
      try {
        await page.evaluate(`(() => {
          const ta = document.getElementById('${SINK_ID}') || document.createElement('textarea');
          if (!ta.id) { ta.id = '${SINK_ID}'; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; (document.body || document.documentElement).appendChild(ta); }
          ta.value = ${JSON.stringify(oldClipboard)};
          ta.focus();
          ta.select();
          return true;
        })()`);
        await keyDown('c', 'KeyC', 67, ['copy']);
        await sleep(150);
      } catch { /* ignore */ }
    }
    await removeSink();
  }

  const rawText = String(extracted || '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const isSheet = modeInfo?.mode === 'sheet';

  let text = rawText;
  let markdown = rawText;
  let tables = [];
  if (isSheet && rawText) {
    const rows = parseTsv(rawText);
    const nonEmpty = rows.filter((r) => r.some((c) => String(c || '').trim() !== ''));
    if (nonEmpty.length) {
      // 去掉每行尾部多余的空单元格
      const trimmed = nonEmpty.map((r) => {
        const c = r.slice();
        while (c.length > 1 && String(c[c.length - 1] || '').trim() === '') c.pop();
        return c;
      });
      const width = Math.max(...trimmed.map((r) => r.length));
      const pad = (r) => { const c = r.slice(); while (c.length < width) c.push(''); return c; };
      const grid = trimmed.map(pad);
      const headers = grid[0].map((h, i) => String(h || '').trim() || `col${i + 1}`);
      const bodyRows = grid.slice(1).map((r) => r.map((c) => String(c ?? '').trim()));
      tables = [{ headers, rows: bodyRows }];
      const fmt = (c) => String(c ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
      const lines = [
        '| ' + headers.map(fmt).join(' | ') + ' |',
        '| ' + headers.map(() => '---').join(' | ') + ' |',
        ...bodyRows.map((r) => '| ' + r.map(fmt).join(' | ') + ' |'),
      ];
      markdown = lines.join('\n');
      text = markdown;
    }
  }

  return {
    url: await page.url().catch(() => ''),
    title: await page.title().catch(() => ''),
    text,
    markdown,
    text_length: text.length,
    editable: false,
    tables,
    hasContentEditable: true,
    via: 'clipboard',
    mode: isSheet ? 'sheet' : 'doc',
  };
}

/** 解析 TSV（支持引号包裹的单元格与单元格内换行） */
function parseTsv(raw) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const s = String(raw || '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') { inQuotes = true; continue; }
    if (ch === '\t') { row.push(cell); cell = ''; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
    if (ch === '\r') continue;
    cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

const FOCUS_EDITABLE_JS = `(() => {
  const isVisible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  const list = Array.from(document.querySelectorAll('[contenteditable="true"], .ql-editor, .ProseMirror, .melo-editor'))
    .filter(isVisible)
    .map((el) => ({ el, len: (el.innerText || '').length }))
    .sort((a, b) => b.len - a.len);
  if (!list.length) return { ok: false, error: '未找到可编辑区域（文档可能为只读、无编辑权限或页面未加载完成）' };
  const el = list[0].el;
  try { el.focus(); } catch (e) {}
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (e) {}
  return { ok: true, length: (el.innerText || '').length, tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 80) };
})()`;

/** 在可编辑区域末尾插入文本（优先原生 Input.insertText，失败回退 execCommand） */
export async function appendToEditable(page, text) {
  const focus = await page.evaluate(FOCUS_EDITABLE_JS);
  if (!focus?.ok) throw new CommandExecutionError(focus?.error || '未找到可编辑区域');
  let method = 'insert-text';
  try {
    await page._send('insert-text', { text });
    await new Promise((r) => setTimeout(r, 250));
  } catch {
    method = 'execCommand';
    const res = await page.evaluate(`(() => { try { return document.execCommand('insertText', false, ${JSON.stringify(text)}); } catch (e) { return false; } })()`);
    if (!res) throw new CommandExecutionError('向文档插入文本失败（编辑区可能不响应输入）');
  }
  return { method, ...focus };
}

const DOC_LINK_EXTRACT_JS = (limit) => `(() => {
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const out = [];
  const seen = new Set();
  for (const a of document.querySelectorAll('a[href*="docs.qq.com/"], a[href^="/doc/"], a[href^="/sheet/"], a[href^="/slide/"], a[href^="/form/"]')) {
    const href = a.href || '';
    if (!/docs\\.qq\\.com\\/(doc|sheet|slide|form|smartsheet)\\//.test(href)) continue;
    if (seen.has(href)) continue;
    const text = clean(a.innerText || a.textContent || a.getAttribute('title') || '');
    if (!text || text.length > 200) continue;
    const r = a.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    seen.add(href);
    const typeMatch = href.match(/docs\\.qq\\.com\\/([a-z]+)\\//);
    out.push({ title: text, url: href, type: typeMatch ? typeMatch[1] : 'doc' });
    if (out.length >= ${Number(limit) || 100}) break;
  }
  return out;
})()`;

export async function extractDocLinks(page, limit = 100) {
  return page.evaluate(DOC_LINK_EXTRACT_JS(limit));
}
