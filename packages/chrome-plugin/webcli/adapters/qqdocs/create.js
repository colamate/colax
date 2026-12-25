import { cli, Strategy } from '../../src/registry.js';
import { AuthRequiredError, CommandExecutionError } from '../../src/errors.js';
import { docInfoFromUrl, getDocTitle, saveLastDoc, assertLoggedIn } from './_shared.js';

const HOME_URL = 'https://docs.qq.com/desktop/';

const NEW_BUTTON_JS = `(() => {
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  const all = Array.from(document.querySelectorAll('button, a, [role="button"], div, span'));
  const cands = all.filter((el) => {
    const t = norm(el.innerText);
    if (!visible(el) || !t || t.length > 16) return false;
    // 中英文界面：新建 / New / Create；排除 New Task 等
    return /^(?:\\+\\s*)?(?:新建|New|Create)(?:\\s*[▾▼])?$|^新建(?:文档|表格|幻灯片)/i.test(t);
  });
  cands.sort((a, b) => norm(a.innerText).length - norm(b.innerText).length);
  if (!cands.length) return { ok: false, error: '未找到“新建”按钮' };
  const clickable = cands[0].closest('button, a, [role="button"]') || cands[0];
  try { clickable.click(); } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  return { ok: true, text: norm(cands[0].innerText) };
})()`;

function menuItemJs(type) {
  const patterns = {
    doc: '^Doc$|在线文档|智能文档|新建文档|^文档$|Online Doc(?:ument)?|Blank Doc(?:ument)?|^Document$|^Word$|New Doc(?:ument)?',
    sheet: '在线表格|^表格$|Online Sheet|Spreadsheet|^Excel$|^Sheet$|New Sheet',
    slide: '在线幻灯片|幻灯片$|Online Slide|Presentation|PowerPoint|^Slide$|New Slide',
    form: '在线收集表|收集表|在线表单|Online Form|Collection Form|^Form$|New Form',
    smartsheet: '智能表格|Smart ?Sheet|New Smart ?Sheet',
  };
  const pat = patterns[type] || patterns.doc;
  return `(() => {
    const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
    const visible = (el) => {
      if (!el || !el.getBoundingClientRect) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      const st = getComputedStyle(el);
      return st.display !== 'none' && st.visibility !== 'hidden';
    };
    const re = new RegExp(${JSON.stringify(pat)});
    const all = Array.from(document.querySelectorAll('button, a, [role="button"], li, div, span'));
    const cands = all.filter((el) => {
      const t = norm(el.innerText);
      if (!visible(el) || !t || t.length > 24 || !re.test(t)) return false;
      // 排除整页容器（子项文本远长于自身时跳过）
      return el.children.length <= 3;
    });
    cands.sort((a, b) => norm(a.innerText).length - norm(b.innerText).length);
    if (!cands.length) return { ok: false, error: '未找到类型菜单项' };
    // 若命中项仍包含较多子元素，选最内层可点击祖先
    const pick = cands[0];
    const clickable = pick.closest('button, a, [role="button"], li') || pick;
    try { clickable.click(); } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    return { ok: true, text: norm(pick.innerText) };
  })()`;
}

function renameTitleJs(title) {
  return `(() => {
    const val = ${JSON.stringify(title)};
    const visible = (el) => {
      if (!el || !el.getBoundingClientRect) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      const st = getComputedStyle(el);
      return st.display !== 'none' && st.visibility !== 'hidden';
    };
    const inputSels = ['input[class*="doc-title"]', '[class*="doc-title"] input', '[class*="title-input"] input', 'input[class*="title"]', 'input[placeholder*="标题"]', 'input[placeholder*="未命名"]', 'input[placeholder*="Untitled"]', 'input[placeholder*="Title"]'];
    for (const sel of inputSels) {
      const el = Array.from(document.querySelectorAll(sel)).find(visible);
      if (!el) continue;
      try { el.focus(); } catch (e) {}
      try {
        const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (desc && desc.set) desc.set.call(el, val); else el.value = val;
      } catch (e) { el.value = val; }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try { el.blur(); } catch (e) {}
      return { ok: true, via: 'input' };
    }
    const ceSels = ['[class*="doc-title"][contenteditable="true"]', '[class*="title"][contenteditable="true"]'];
    for (const sel of ceSels) {
      const el = Array.from(document.querySelectorAll(sel)).find(visible);
      if (!el) continue;
      try { el.focus(); } catch (e) {}
      el.textContent = val;
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: val })); } catch (e) { el.dispatchEvent(new Event('input', { bubbles: true })); }
      try { el.blur(); } catch (e) {}
      return { ok: true, via: 'contenteditable' };
    }
    return { ok: false, error: '未找到标题编辑框' };
  })()`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const command = cli({
  site: 'qqdocs',
  name: 'create',
  access: 'write',
  description: '新建腾讯文档（通过桌面端 UI 自动化，可指定标题与类型）',
  domain: 'docs.qq.com',
  strategy: Strategy.UI,
  siteSession: 'persistent',
  args: [
    { name: 'title', positional: true, required: false, help: '新文档标题（可选，自动重命名尽力而为）' },
    { name: 'type', default: 'doc', choices: ['doc', 'sheet', 'slide', 'form', 'smartsheet'], help: '文档类型' },
  ],
  example: 'wpro qqdocs create "周报草稿" --type doc',
  func: async (page, kwargs) => {
    const type = ['doc', 'sheet', 'slide', 'form', 'smartsheet'].includes(kwargs.type) ? kwargs.type : 'doc';
    const title = kwargs.title ? String(kwargs.title) : '';

    await page.goto(HOME_URL, { settleMs: 1500 });
    await page.wait({ time: 1.2 });

    // 登录检查
    await assertLoggedIn(page);

    const beforeUrl = await page.evaluate('location.href').catch(() => '');
    const preUrls = new Set();
    try {
      const tabsBefore = await page.tabs();
      for (const t of tabsBefore || []) if (t?.url) preUrls.add(t.url);
    } catch { /* ignore */ }
    const clickNew = await page.evaluate(NEW_BUTTON_JS);
    await page.wait({ time: 0.7 });
    let clickMenu = await page.evaluate(menuItemJs(type));
    if (!clickMenu?.ok) {
      // 可能菜单未展开：再试一次点击“新建”，然后点类型
      await page.evaluate(NEW_BUTTON_JS).catch(() => {});
      await page.wait({ time: 0.7 });
      clickMenu = await page.evaluate(menuItemJs(type));
    }
    if (!clickMenu?.ok) {
      throw new CommandExecutionError(
        `新建文档失败：${clickMenu?.error || clickNew?.error || '无法点击新建菜单'}（type=${type}）`,
        '腾讯文档页面结构可能已更新。可在浏览器中手动新建文档，复制 URL 后用 `wpro qqdocs read/append <url>` 操作',
      );
    }

    // 等待跳转到新文档 URL（可能在当前标签页或新标签页）
    const docUrlRe = /docs\.qq\.com\/(doc|sheet|slide|form|smartsheet)\/([A-Za-z0-9_-]{8,})/i;
    let newUrl = '';
    const deadline = Date.now() + 15000;
    let switched = false;
    while (Date.now() < deadline) {
      await sleep(350);
      try {
        const cur = await page.evaluate('location.href');
        if (docUrlRe.test(cur)) { newUrl = cur; break; }
      } catch { /* 页面切换中 */ }
      if (!switched) {
        try {
          const tabs = await page.tabs();
          const hit = (tabs || []).find((t) => docUrlRe.test(t.url || '') && !preUrls.has(t.url || '') && t.url !== beforeUrl);
          if (hit) {
            await page.selectTab(hit.index);
            newUrl = hit.url;
            switched = true;
            break;
          }
        } catch { /* ignore */ }
      }
    }
    if (!newUrl) {
      throw new CommandExecutionError(
        '已点击新建，但未在 15 秒内跳转到新文档页面',
        '可能触发登录/验证，或页面 UI 有变化；请检查浏览器标签页或在 `wpro browser state` 中查看页面',
      );
    }

    await page.wait({ time: 1.5 });
    let titleApplied = false;
    let renameError = '';
    if (title) {
      try {
        // 等编辑器渲染
        await page.wait({ time: 0.8 });
        const r = await page.evaluate(renameTitleJs(title));
        titleApplied = !!r?.ok;
        if (!r?.ok) renameError = r?.error || '';
      } catch (e) {
        renameError = e?.message || String(e);
      }
    }
    const info = docInfoFromUrl(newUrl);
    const actualTitle = titleApplied ? title : await getDocTitle(page).catch(() => '');
    saveLastDoc({ url: newUrl, doc_id: info.id, type: info.type, title: actualTitle });

    const data = {
      url: newUrl,
      doc_id: info.id,
      type: info.type,
      title: actualTitle,
      title_applied: titleApplied,
      ...(title && !titleApplied ? { title_error: renameError || '未找到标题编辑框，已创建但未重命名' } : {}),
      opened_via_menu: clickMenu.text,
    };
    return {
      data,
      title: '',
      text: [
        `✓ 已新建腾讯文档`,
        `URL : ${data.url}`,
        `类型: ${data.type} · 文档ID: ${data.doc_id}`,
        `标题: ${data.title || '(默认标题)'}${title && !titleApplied ? '（重命名未生效：' + data.title_error + '）' : ''}`,
      ].join('\n'),
    };
  },
});
