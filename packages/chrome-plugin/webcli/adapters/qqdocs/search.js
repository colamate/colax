import { cli, Strategy } from '../../src/registry.js';
import { ArgumentError, EmptyResultError, CommandExecutionError } from '../../src/errors.js';
import { assertLoggedIn, detectLoginState, extractDocLinks, getDocTitle } from './_shared.js';

const HOME_URL = 'https://docs.qq.com/desktop/';

const FIND_SEARCH_INPUT_JS = `(() => {
  const visible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  const inputs = Array.from(document.querySelectorAll('input')).filter((el) => {
    if (!visible(el)) return false;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return !['hidden', 'checkbox', 'radio', 'file', 'submit', 'button'].includes(type);
  });
  const hay = (el) => [el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.className, el.id, el.getAttribute('name')].join(' ');
  const pick = inputs.find((el) => /搜索|search|查找/i.test(hay(el))) || (inputs.length === 1 ? inputs[0] : null);
  if (!pick) return { ok: false, count: inputs.length };
  try { pick.focus(); } catch (e) {}
  return { ok: true, placeholder: pick.getAttribute('placeholder') || '' };
})()`;

async function searchOnPage(page, query) {
  const found = await page.evaluate(FIND_SEARCH_INPUT_JS);
  if (!found?.ok) return { ok: false, reason: '未找到搜索输入框' };
  const active = await page.evaluate(`document.activeElement && document.activeElement.tagName === 'INPUT'`);
  if (!active) return { ok: false, reason: '搜索框未能聚焦' };
  await page._send('insert-text', { text: query });
  await page.wait({ time: 0.3 });
  const typed = await page.evaluate('document.activeElement && document.activeElement.value || ""');
  if (!String(typed).includes(query)) {
    // 回退：通过原生 setter 设值
    await page.evaluate(`(() => {
      const el = document.activeElement;
      if (!el) return false;
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      if (desc && desc.set) desc.set.call(el, ${JSON.stringify(query)}); else el.value = ${JSON.stringify(query)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  }
  await page.pressKey('Enter').catch(() => {});
  return { ok: true, placeholder: found.placeholder || '' };
}

export const command = cli({
  site: 'qqdocs',
  name: 'search',
  access: 'read',
  description: '在腾讯文档桌面端搜索文档（需要登录态）',
  domain: 'docs.qq.com',
  strategy: Strategy.UI,
  siteSession: 'persistent',
  args: [
    { name: 'query', positional: true, required: true, help: '搜索关键词' },
    { name: 'limit', type: 'int', default: 20, help: '返回结果数' },
  ],
  columns: [
    { key: 'rank', label: '#', max: 4 },
    { key: 'title', label: '标题', max: 40 },
    { key: 'type', label: '类型', max: 10 },
    { key: 'url', label: '链接', max: 60 },
  ],
  example: 'wpro qqdocs search "周报" --limit 10 --json',
  func: async (page, kwargs) => {
    const query = String(kwargs.query ?? '').trim();
    if (!query) throw new ArgumentError('搜索关键词不能为空');
    const limit = Math.max(1, Math.min(100, Number(kwargs.limit) || 20));

    await page.goto(HOME_URL, { settleMs: 1500 });
    await page.wait({ time: 1.2 });
    await assertLoggedIn(page);

    const s = await searchOnPage(page, query);
    if (!s.ok) {
      throw new CommandExecutionError(
        `腾讯文档搜索失败：${s.reason}`,
        '桌面端 DOM 可能已变化；可打开 `wpro browser state` 查看页面元素定位搜索框',
      );
    }
    await page.wait({ time: 1.8 });

    let links = [];
    try { links = await extractDocLinks(page, limit * 5); } catch { links = []; }
    if (!links?.length) {
      await page.wait({ time: 1.5 });
      try { links = await extractDocLinks(page, limit * 5); } catch { links = []; }
    }
    const title = await getDocTitle(page).catch(() => '');
    const rows = (links || []).map((l, i) => ({ rank: i + 1, ...l })).slice(0, limit);
    if (!rows.length) {
      if (/没有找到|无搜索结果|暂无相关/.test(String(title))) {
        throw new EmptyResultError('qqdocs search', `未找到与 "${query}" 相关的文档`);
      }
      throw new EmptyResultError(
        'qqdocs search',
        `未提取到搜索结果（关键词: ${query}）`,
        '可能搜索 UI 或结果列表 DOM 已变化；请在浏览器中查看搜索页面，或直接用 `wpro qqdocs read <url>` 读取已知文档',
      );
    }
    return {
      data: rows,
      columns: [
        { key: 'rank', label: '#', max: 4 },
        { key: 'title', label: '标题', max: 40 },
        { key: 'type', label: '类型', max: 10 },
        { key: 'url', label: '链接', max: 60 },
      ],
      rows,
      title: `腾讯文档搜索: ${query}（${rows.length} 条）`,
    };
  },
});
