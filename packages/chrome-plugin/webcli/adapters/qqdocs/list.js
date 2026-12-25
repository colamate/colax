import { cli, Strategy } from '../../src/registry.js';
import { ArgumentError, CommandExecutionError, EmptyResultError } from '../../src/errors.js';
import { assertLoggedIn } from './_shared.js';

const VIEW_URLS = {
  recent: 'https://docs.qq.com/desktop/',
  mydoc: 'https://docs.qq.com/desktop/mydoc',
  cloud: 'https://docs.qq.com/desktop/mydoc',
  stared: 'https://docs.qq.com/desktop/stared',
  starred: 'https://docs.qq.com/desktop/stared',
  star: 'https://docs.qq.com/desktop/stared',
  trash: 'https://docs.qq.com/desktop/trash',
  storage: 'https://docs.qq.com/desktop/storage',
};

const VIEW_LABELS = {
  recent: '最近文档',
  mydoc: '云盘',
  stared: '收藏',
  trash: '回收站',
  storage: '存储空间',
};

function resolveView(view) {
  const raw = String(view || 'recent').trim();
  if (/^https?:\/\//i.test(raw)) {
    let u;
    try { u = new URL(raw); } catch { throw new ArgumentError(`无效的 URL: ${raw}`); }
    if (!/(^|\.)docs\.qq\.com$/i.test(u.hostname)) throw new ArgumentError(`不是腾讯文档链接: ${raw}`);
    return { url: u.href, label: u.pathname.replace(/\/+$/g, '') || '自定义' };
  }
  const key = raw.toLowerCase();
  const url = VIEW_URLS[key];
  if (!url) {
    throw new ArgumentError(
      `未知视图: ${raw}`,
      '可选值: recent（最近）| mydoc（云盘）| stared（收藏）| trash（回收站）| storage（存储空间），或直接传腾讯文档桌面端 URL',
    );
  }
  return { url, label: VIEW_LABELS[key === 'cloud' ? 'mydoc' : key === 'starred' || key === 'star' ? 'stared' : key] || key };
}

const EXTRACT_ROWS_JS = `(() => {
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const isVisible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  // 从 React fiber 的 memoizedProps.node 中读取虚拟列表行数据（滚动后的行没有 <a> 链接）
  const readReactNode = (li) => {
    try {
      const fk = Object.keys(li).find((k) => k.startsWith('__reactFiber'));
      if (!fk) return null;
      let f = li[fk];
      for (let i = 0; f && i < 8; i++, f = f.return) {
        const p = f.memoizedProps;
        if (p && p.node && typeof p.node === 'object' && (p.node.url || p.node.title)) return p.node;
      }
    } catch (e) {}
    return null;
  };
  const typeFromMimeOrUrl = (mime, href) => {
    const m = String(mime || '').toLowerCase();
    if (m.includes('.doc')) return 'doc';
    if (m.includes('.sheet')) return 'sheet';
    if (m.includes('.slide')) return 'slide';
    if (m.includes('.form')) return 'form';
    if (m.includes('.smartsheet')) return 'smartsheet';
    if (m.includes('.pdf')) return 'pdf';
    if (m.includes('.aio')) return 'aio';
    if (m.includes('.board')) return 'board';
    if (m.includes('.mind')) return 'mind';
    if (m.includes('.flowchart')) return 'flowchart';
    const mm = String(href || '').match(/docs\\.qq\\.com\\/(doc|sheet|slide|form|smartsheet|aio|pdf|board|mind|flowchart)\\//i);
    return mm ? mm[1].toLowerCase() : '';
  };
  const out = [];
  for (const li of document.querySelectorAll('li[class*="desktop-list-item"], [class*="desktop-list-item-pc"]')) {
    if (!isVisible(li)) continue;
    // 只取叶子行，避免虚拟列表容器嵌套导致重复
    const a = li.querySelector('a.desktop-node-link[href], a[href*="docs.qq.com/"], a[href^="/doc/"], a[href^="/sheet/"]');
    const rn = !a ? readReactNode(li) : null;
    let href = a ? (a.href || '') : '';
    if (!href && rn && rn.url) href = String(rn.url).startsWith('//') ? 'https:' + rn.url : String(rn.url);
    if (!href || !/^https?:/i.test(href)) continue;
    let title = a ? norm(a.getAttribute('title') || a.innerText || (li.querySelector('.desktop-node-title') || {}).innerText || '') : '';
    if (!title && rn) title = norm(rn.title || '');
    if (!title) title = norm((li.querySelector('.desktop-node-title, [title]') || {}).innerText || (li.querySelector('[title]') || {}).getAttribute?.('title') || '');
    if (!title) continue;
    const cols = Array.from(li.querySelectorAll('.desktop-list-column'));
    const colText = (part) => {
      const el = cols.find((c) => String(c.className).includes(part));
      return el ? norm(el.innerText || el.textContent || '') : '';
    };
    let type = '';
    if (/\\/desktop\\/mydoc\\/folder\\//.test(href)) type = 'folder';
    else type = typeFromMimeOrUrl(rn && rn.mimeType, href) || 'file';
    let docId = '';
    try {
      const u = new URL(href);
      const seg = u.pathname.split('/').filter(Boolean);
      docId = seg[seg.length - 1] || '';
    } catch (e) {}
    const starredEl = li.querySelector('.desktop-icon-star');
    const starred = (!!starredEl && /(active|starred|favorited|selected|yellow|on)(?![a-z])/i.test(String(starredEl.className || ''))) || !!(rn && rn.isCollected === true);
    out.push({
      title,
      type: type || 'file',
      doc_id: docId,
      owner: colText('list-col-user') || (rn && rn.owner && (rn.owner.name || rn.owner.nickname)) || '',
      location: colText('list-col-location'),
      modified: colText('list-col-date'),
      size: colText('list-col-size'),
      starred,
      url: href,
      _row_key: href + '||' + title,
    });
  }
  return out;
})()`;

async function extractVisibleRows(page) {
  try {
    return await page.evaluate(EXTRACT_ROWS_JS);
  } catch {
    return [];
  }
}

async function scrollList(page, top) {
  return page.evaluate(`(() => {
    const candidates = Array.from(document.querySelectorAll('.docs-scrollbars-view, [class*="desktop-list-view"], [class*="scroller"]'));
    const el = candidates.find((e) => e.scrollHeight > e.clientHeight + 20) || null;
    if (!el) return { ok: false };
    if (${top ? 'true' : 'false'}) el.scrollTop = 0;
    else el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + Math.max(300, Math.floor(el.clientHeight * 0.85)));
    el.dispatchEvent(new Event('scroll', { bubbles: true }));
    return { ok: true, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
  })()`);
}

export const command = cli({
  site: 'qqdocs',
  name: 'list',
  aliases: ['ls', 'docs'],
  access: 'read',
  description: '列出腾讯文档（最近文档 / 云盘 / 收藏 / 回收站，或指定文件夹 URL）',
  domain: 'docs.qq.com',
  strategy: Strategy.COOKIE,
  siteSession: 'persistent',
  args: [
    { name: 'view', positional: true, required: false, default: 'recent', help: '视图: recent|mydoc|stared|trash|storage 或腾讯文档桌面端 URL' },
    { name: 'limit', type: 'int', default: 100, help: '最多返回条数（1-500，自动滚动虚拟列表加载）' },
  ],
  columns: [
    { key: 'rank', label: '#', max: 4 },
    { key: 'title', label: '名称', max: 42 },
    { key: 'type', label: '类型', max: 11 },
    { key: 'owner', label: '所有者', max: 10 },
    { key: 'location', label: '位置', max: 12 },
    { key: 'modified', label: '时间', max: 14 },
    { key: 'size', label: '大小', max: 10 },
  ],
  example: 'wpro qqdocs list recent --limit 50 --json   |   wpro qqdocs list mydoc',
  func: async (page, kwargs) => {
    const { url, label } = resolveView(kwargs.view);
    const limit = Math.max(1, Math.min(500, Number(kwargs.limit) || 100));

    await page.goto(url, { settleMs: 1200 });
    await page.wait({ selector: 'li[class*="desktop-list-item"], [class*="desktop-list-view-inner"]', timeoutMs: 8000 }).catch(() => {});
    await assertLoggedIn(page);

    // 等待首批带真实数据（标题/链接）的行渲染完成
    let initial = [];
    for (let i = 0; i < 24; i++) {
      await page.wait({ time: 0.3 });
      initial = await extractVisibleRows(page);
      if (initial.length) break;
    }
    // 若列表区域可滚动，等滚动容器高度稳定后再开始滚动加载
    await page.wait({ time: 0.3 });

    const merged = new Map();
    const addRows = (rows) => {
      let added = 0;
      for (const r of rows || []) {
        if (!r || !r._row_key || merged.has(r._row_key)) continue;
        if (merged.size >= limit) break;
        merged.set(r._row_key, r);
        added++;
      }
      return added;
    };

    await scrollList(page, true).catch(() => {});
    await page.wait({ time: 0.35 });
    addRows(await extractVisibleRows(page));
    addRows(initial);

    let stagnant = 0;
    let bottomStagnant = 0;
    for (let i = 0; i < 100 && merged.size < limit; i++) {
      const sc = await scrollList(page, false).catch(() => null);
      await page.wait({ time: 0.45 });
      const rows = await extractVisibleRows(page);
      const added = addRows(rows);
      if (added === 0) stagnant++;
      else stagnant = 0;
      const scrollable = sc?.ok && sc.scrollHeight > sc.clientHeight + 2;
      const atBottom = !scrollable || (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2);
      if (atBottom) {
        if (added === 0) {
          // 触底后再多等一会，虚拟列表可能是异步加载下一页
          bottomStagnant++;
          if (bottomStagnant >= 3) break;
          await page.wait({ time: 0.9 });
          const more = await extractVisibleRows(page);
          const addedMore = addRows(more);
          if (addedMore) { stagnant = 0; bottomStagnant = 0; }
          continue;
        }
        bottomStagnant = 0;
      }
      if (stagnant >= 4) break;
    }

    const rows = [...merged.values()].slice(0, limit).map((r, i) => {
      const { _row_key, ...rest } = r;
      return { rank: i + 1, ...rest };
    });

    if (!rows.length) {
      throw new EmptyResultError(
        `qqdocs list (${label})`,
        `未读取到文档列表（视图: ${label}）`,
        '确认账号已登录且对应列表非空；可尝试在浏览器中打开该页面后重试',
      );
    }
    const viewName = VIEW_LABELS[String(kwargs.view || 'recent').toLowerCase()] || label;
    const title = `腾讯文档 · ${viewName}（${rows.length} 条）`;
    const columns = [
      { key: 'rank', label: '#', max: 4 },
      { key: 'title', label: '名称', max: 42 },
      { key: 'type', label: '类型', max: 11 },
      { key: 'owner', label: '所有者', max: 10 },
      { key: 'location', label: '位置', max: 12 },
      { key: 'modified', label: '时间', max: 14 },
      { key: 'size', label: '大小', max: 10 },
    ];
    return { data: rows, columns, rows, title };
  },
});
