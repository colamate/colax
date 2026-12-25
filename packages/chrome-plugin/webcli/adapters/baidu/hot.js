import { cli, Strategy } from '../../src/registry.js';
import { EmptyResultError, CommandExecutionError } from '../../src/errors.js';

const EXTRACT_JS = `(() => {
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  const rows = [];
  const seen = new Set();
  const push = (r) => {
    if (!r.title || r.title.length < 2 || seen.has(r.title)) return;
    seen.add(r.title);
    rows.push({ rank: rows.length + 1, ...r });
  };
  // 主结构（2025+ 百度热搜 DOM）：[data-rank-body] 条目，带 data-rank-* 属性
  for (const body of document.querySelectorAll('[data-rank-body]')) {
    if (!visible(body)) continue;
    const scope = body.closest('[class^="row_"], [class*="category-wrap"], li') || body.parentElement || body;
    const titleEl = body.querySelector('[data-rank-title-text], [data-rank-title], [class*="title-text"], [class*="row-title"]');
    const title = clean(titleEl ? (titleEl.innerText || titleEl.textContent) : '');
    const descEl = body.querySelector('[data-rank-desc], [class*="desc_"]');
    const countEl = body.querySelector('[class*="count-num"], [data-rank-count]');
    const a = scope.querySelector('a[href]') || body.closest('a[href]');
    let hot = clean(countEl ? (countEl.innerText || countEl.textContent) : '').replace(/热搜指数/g, '').trim();
    if (!hot) {
      const countWrap = body.querySelector('[data-rank-count]');
      if (countWrap) hot = clean(countWrap.innerText || '').replace(/热搜指数/g, '').trim();
    }
    push({
      title,
      hot,
      desc: clean(descEl ? (descEl.innerText || descEl.textContent) : '').slice(0, 160),
      url: a ? a.href : '',
    });
  }
  // 旧版结构回退
  if (!rows.length) {
    for (const el of document.querySelectorAll('[class*="category-wrap"], [class*="hot-item"]')) {
      if (!visible(el)) continue;
      const titleEl = el.querySelector('[class*="c-single-text-ellipsis"], .hot-title');
      const title = clean(titleEl ? (titleEl.innerText || titleEl.textContent) : '');
      const hotEl = el.querySelector('[class*="hot-index"], .hot-index');
      const descEl = el.querySelector('[class*="hot-desc"], [class*="item-desc"]');
      const a = el.querySelector('a[href]');
      push({
        title,
        hot: clean(hotEl ? (hotEl.innerText || hotEl.textContent) : '').replace(/^热搜$/, ''),
        desc: clean(descEl ? (descEl.innerText || descEl.textContent) : '').slice(0, 160),
        url: a ? a.href : '',
      });
    }
  }
  // 最终回退：直接从热搜链接提取
  if (!rows.length) {
    for (const a of document.querySelectorAll('a[href*="baidu.com/s?wd="], a[href*="/s?wd="]')) {
      if (!visible(a)) continue;
      const text = clean(a.innerText || a.textContent);
      if (!text) continue;
      const m = text.match(/^(\\d{1,2})\\s+(.+)$/);
      const title = m ? m[2] : text;
      push({ title, hot: '', desc: '', url: a.href });
    }
  }
  const bodyHead = String(document.body ? document.body.innerText : '').slice(0, 600);
  const captcha = /百度安全验证|安全验证|请输入验证码/.test((document.title || '') + ' ' + bodyHead);
  return { url: location.href, title: document.title, captcha, rows };
})()`;

export const command = cli({
  site: 'baidu',
  name: 'hot',
  access: 'read',
  description: '百度实时热搜榜（公开页面）',
  domain: 'top.baidu.com',
  strategy: Strategy.PUBLIC,
  args: [
    { name: 'limit', type: 'int', default: 30, help: '返回条数' },
  ],
  columns: [
    { key: 'rank', label: '#', max: 4 },
    { key: 'title', label: '热搜', max: 40 },
    { key: 'hot', label: '热度', max: 12 },
    { key: 'desc', label: '摘要', max: 48 },
  ],
  example: 'wpro baidu hot --limit 10',
  func: async (page, kwargs) => {
    const limit = Math.max(1, Math.min(50, Number(kwargs.limit) || 30));
    await page.goto('https://top.baidu.com/board?tab=realtime', { settleMs: 1000 });
    await page.wait({ selector: '[data-rank-body], [class*="category-wrap"], [class*="c-single-text-ellipsis"], a[href*="baidu.com/s?wd="]', timeoutMs: 7000 }).catch(() => {});
    await page.wait({ time: 0.4 });
    const raw = await page.evaluate(EXTRACT_JS);
    if (!raw || raw.captcha) {
      throw new CommandExecutionError('百度热搜页返回了安全验证，无法提取', '稍后重试');
    }
    const rows = (raw.rows || []).slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
    if (!rows.length) {
      throw new EmptyResultError('baidu hot', '未提取到热搜条目（页面结构可能已变化）', '可用 `wpro browser state` 检查页面');
    }
    return {
      data: rows,
      columns: [
        { key: 'rank', label: '#', max: 4 },
        { key: 'title', label: '热搜', max: 40 },
        { key: 'hot', label: '热度', max: 12 },
        { key: 'desc', label: '摘要', max: 48 },
      ],
      rows,
      title: `百度实时热搜（${rows.length} 条）`,
    };
  },
});
