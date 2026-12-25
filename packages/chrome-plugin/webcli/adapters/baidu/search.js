import { cli, Strategy } from '../../src/registry.js';
import { EmptyResultError, CommandExecutionError, BrowserCommandError } from '../../src/errors.js';

const EXTRACT_JS = `(() => {
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden';
  };
  const blocks = new Set();
  document.querySelectorAll('#content_left > div, #content_left .result, #content_left .c-container, #content_left div[class*="result"]')
    .forEach((el) => blocks.add(el));
  const rows = [];
  const seen = new Set();
  for (const el of blocks) {
    if (!visible(el)) continue;
    const h3 = el.querySelector('h3, .t');
    if (!h3) continue;
    const title = clean(h3.innerText || h3.textContent);
    if (!title) continue;
    const a = h3.querySelector('a') || el.querySelector('a[href]');
    let url = a ? a.href : '';
    const mu = el.getAttribute('mu') || el.getAttribute('data-url') || '';
    if (mu && /^https?:/i.test(mu)) url = mu;
    try {
      const tools = el.getAttribute('data-tools');
      if (tools) {
        const j = JSON.parse(tools);
        if (j && j.url && /^https?:/i.test(j.url) && !mu) url = j.url;
      }
    } catch (e) {}
    const cite = el.querySelector('.c-showurl, cite, .site-name, [class*="source"], [class*="site"]');
    const source = clean(cite ? (cite.innerText || cite.textContent) : '');
    const clone = el.cloneNode(true);
    clone.querySelectorAll('h3, script, style, noscript').forEach((n) => n.remove());
    let abstract = clean(clone.innerText || clone.textContent || '');
    abstract = abstract.replace(/^[\\s\\-—|·]+/, '').slice(0, 320);
    const key = url + '||' + title;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ title, url, source, abstract });
  }
  const bodyHead = String(document.body ? document.body.innerText : '').slice(0, 800);
  const captcha = /百度安全验证|安全验证|请输入验证码|网络不给力/.test((document.title || '') + ' ' + bodyHead);
  return { url: location.href, title: document.title, captcha, rows };
})()`;

export const command = cli({
  site: 'baidu',
  name: 'search',
  aliases: ['s'],
  access: 'read',
  description: '百度网页搜索（公开页面，无需登录）',
  domain: 'www.baidu.com',
  strategy: Strategy.PUBLIC,
  args: [
    { name: 'query', positional: true, required: true, help: '搜索关键词' },
    { name: 'limit', type: 'int', default: 10, help: '返回结果数（1-50）' },
    { name: 'page', type: 'int', default: 1, help: '结果页码（从 1 开始）' },
  ],
  columns: [
    { key: 'rank', label: '#', max: 4 },
    { key: 'title', label: '标题', max: 46 },
    { key: 'source', label: '来源', max: 20 },
    { key: 'url', label: '链接', max: 60 },
  ],
  example: 'wpro baidu search "WebCli_PRO" --limit 5 --json',
  func: async (page, kwargs) => {
    const limit = Math.max(1, Math.min(50, Number(kwargs.limit) || 10));
    const pageNo = Math.max(1, Number(kwargs.page) || 1);
    const wd = encodeURIComponent(String(kwargs.query ?? '').trim());
    if (!wd) throw new CommandExecutionError('搜索关键词不能为空');
    const rn = Math.min(50, Math.max(limit, 10));
    const url = `https://www.baidu.com/s?wd=${wd}&pn=${(pageNo - 1) * 10}&rn=${rn}&ie=utf-8`;
    await page.goto(url, { settleMs: 900 });
    await page.wait({ selector: '#content_left .result, #content_left .c-container, #content_left h3', timeoutMs: 6000 }).catch(() => {});
    // 百度结果异步渲染，稍等补齐
    await page.wait({ time: 0.4 });

    const raw = await page.evaluate(EXTRACT_JS);
    if (!raw || raw.captcha) {
      throw new CommandExecutionError(
        '百度返回了安全验证/验证码页面，无法提取搜索结果',
        '稍后重试，或在浏览器中完成验证后再运行；可降低调用频率',
      );
    }
    const rows = (raw.rows || []).slice(0, limit).map((r, i) => ({
      rank: i + 1,
      title: r.title,
      url: r.url,
      source: r.source,
      abstract: r.abstract,
    }));
    if (!rows.length) {
      throw new EmptyResultError('baidu search', '未提取到百度搜索结果（页面结构可能变化或结果为空）', '可用 `wpro browser state` 查看页面，或加 `--limit` 重试');
    }
    return {
      data: rows,
      columns: [
        { key: 'rank', label: '#', max: 4 },
        { key: 'title', label: '标题', max: 46 },
        { key: 'source', label: '来源', max: 20 },
        { key: 'url', label: '链接', max: 60 },
      ],
      rows,
      title: `百度搜索: ${kwargs.query}（第 ${pageNo} 页，共 ${rows.length} 条）`,
    };
  },
});
