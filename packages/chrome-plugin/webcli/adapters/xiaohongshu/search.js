/**
 * 小红书搜索适配器 — 基于搜索页 DOM 提取。
 * 参考 WebCLI 上游适配器的 DOM 选择器、限速与风险确认机制，并适配 WebCli_PRO 的 page API。
 * 注意：小红书对自动化访问风控严格，请遵守速率限制并避免使用主力账号。
 */
import { cli, Strategy } from '../../src/registry.js';
import { ArgumentError, AuthRequiredError, CommandExecutionError, EmptyResultError } from '../../src/errors.js';
import { checkRateLimit, recordRequest } from '../../src/rate-limit.js';
import { ensureConsent } from '../../src/consent.js';

const WAIT_FOR_CONTENT_JS = `
  new Promise((resolve) => {
    const findNoteCard = () => document.querySelector(
      'section.note-item, section:has(a[href*="/search_result/"]), section:has(a[href*="/explore/"])'
    );
    const detect = () => {
      if (findNoteCard()) return 'content';
      const body = document.body?.innerText || '';
      if (/登录后查看搜索结果|登录后查看更多|扫码登录|手机号登录/.test(body)) return 'login_wall';
      if (/安全验证|验证码|操作频繁|访问受限|risk/.test((document.title || '') + ' ' + body.slice(0, 500))) return 'captcha';
      if (location.href.includes('/login') || location.href.includes('/website-login')) return 'login_wall';
      return null;
    };
    const found = detect();
    if (found) return resolve(found);
    const observer = new MutationObserver(() => {
      const result = detect();
      if (result) { observer.disconnect(); resolve(result); }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { observer.disconnect(); resolve('timeout'); }, 6000);
  })
`;

export function noteIdToDate(url) {
  const match = String(url || '').match(/\/(?:search_result|explore|note)\/([0-9a-f]{24})(?=[?#/]|$)/i);
  if (!match) return '';
  const hex = match[1].substring(0, 8);
  const ts = parseInt(hex, 16);
  if (!ts || ts < 1_000_000_000 || ts > 4_000_000_000) return '';
  return new Date((ts + 8 * 3600) * 1000).toISOString().slice(0, 10);
}

export function stripXhsAuthorDateSuffix(value) {
  const text = (value || '').replace(/\s+/g, ' ').trim();
  const stripped = text
    .replace(/\s*(?:\d{1,2}天前|\d+小时前|\d+分钟前|\d+秒前|刚刚|昨天|前天|\d+周前|\d+个月前|\d{1,2}-\d{1,2}|\d{4}-\d{1,2}-\d{1,2})$/u, '')
    .trim();
  return stripped || text;
}

export function parseLimit(raw) {
  const parsed = Number(raw ?? 20);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    throw new ArgumentError(`--limit 必须是 1 到 100 的整数，收到 ${JSON.stringify(raw)}`);
  }
  if (parsed < 1 || parsed > 100) {
    throw new ArgumentError(`--limit 必须在 1 到 100 之间，收到 ${parsed}`);
  }
  return parsed;
}

export function buildScrollUntilJs(targetCount, maxScrolls = 15) {
  return `
    (async () => {
      const isVisibleNote = (el) => {
        if (el.classList.contains('query-note-item')) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
      };
      const collectNoteCards = () => {
        const classMatches = document.querySelectorAll('section.note-item');
        if (classMatches.length > 0) return classMatches;
        const sections = new Set();
        for (const a of document.querySelectorAll('a[href*="/search_result/"], a[href*="/explore/"]')) {
          const section = a.closest('section');
          if (section) sections.add(section);
        }
        return sections;
      };
      const countItems = () => {
        let count = 0;
        for (const el of collectNoteCards()) {
          if (isVisibleNote(el)) count++;
        }
        return count;
      };
      let lastCount = countItems();
      let plateauRounds = 0;
      for (let i = 0; i < ${Number(maxScrolls) || 15}; i++) {
        if (countItems() >= ${Number(targetCount) || 20}) break;
        const lastHeight = document.body.scrollHeight;
        window.scrollTo(0, lastHeight);
        await new Promise((resolve) => {
          let to;
          const ob = new MutationObserver(() => {
            if (document.body.scrollHeight > lastHeight) {
              clearTimeout(to);
              ob.disconnect();
              setTimeout(resolve, 200);
            }
          });
          ob.observe(document.body, { childList: true, subtree: true });
          to = setTimeout(() => { ob.disconnect(); resolve(null); }, 2500);
        });
        const newCount = countItems();
        if (newCount === lastCount) {
          plateauRounds++;
          if (plateauRounds >= 2) break;
        } else {
          plateauRounds = 0;
          lastCount = newCount;
        }
      }
      return countItems();
    })()
  `;
}

export function buildSearchExtractJs(webHost = 'www.xiaohongshu.com') {
  return `
    (() => {
      const normalizeUrl = (href) => {
        if (!href) return '';
        if (href.startsWith('http://') || href.startsWith('https://')) return href;
        if (href.startsWith('/')) return 'https://${webHost}' + href;
        return '';
      };
      const cleanText = (value) => (value || '').replace(/\\s+/g, ' ').trim();
      const stripXhsAuthorDateSuffix = ${stripXhsAuthorDateSuffix.toString()};
      const isVisibleNote = (el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
      };
      const results = [];
      const seen = new Set();
      const collectNoteCards = () => {
        const classMatches = document.querySelectorAll('section.note-item');
        if (classMatches.length > 0) return classMatches;
        const sections = new Set();
        for (const a of document.querySelectorAll('a[href*="/search_result/"], a[href*="/explore/"]')) {
          const section = a.closest('section');
          if (section) sections.add(section);
        }
        return sections;
      };
      for (const el of collectNoteCards()) {
        if (el.classList?.contains('query-note-item')) continue;
        if (!isVisibleNote(el)) continue;
        const titleEl = el.querySelector('.title, .note-title, a.title, .footer .title span');
        const nameEl = el.querySelector('a.author .name, .author-name, .nick-name, .name');
        const authorWrapEl = el.querySelector('a.author');
        let author = cleanText(nameEl?.textContent || '');
        if (!author && authorWrapEl) {
          const nameChild = authorWrapEl.querySelector('.name');
          author = nameChild ? cleanText(nameChild.textContent || '') : stripXhsAuthorDateSuffix(authorWrapEl.textContent || '');
        }
        const likesEl = el.querySelector('.count, .like-count, .like-wrapper .count');
        const detailLinkEl =
          el.querySelector('a.cover.mask') ||
          el.querySelector('a[href*="/search_result/"]') ||
          el.querySelector('a[href*="/explore/"]') ||
          el.querySelector('a[href*="/note/"]');
        const authorLinkEl = el.querySelector('a.author, a[href*="/user/profile/"]');
        const url = normalizeUrl(detailLinkEl?.getAttribute('href') || '');
        if (!url) continue;
        const key = url;
        if (seen.has(key)) continue;
        seen.add(key);
        let title = cleanText(titleEl?.textContent || '');
        if (!title) {
          const captionSpan = detailLinkEl?.querySelector('span');
          title = cleanText(captionSpan?.textContent || '');
        }
        results.push({
          title,
          author,
          likes: cleanText(likesEl?.textContent || '0'),
          url,
          author_url: normalizeUrl(authorLinkEl?.getAttribute('href') || ''),
        });
      }
      return results;
    })()
  `;
}

export const command = cli({
  site: 'xiaohongshu',
  name: 'search',
  aliases: ['s'],
  access: 'read',
  description: '搜索小红书笔记（DOM 提取 + 限速 + 风险确认）',
  domain: 'www.xiaohongshu.com',
  strategy: Strategy.COOKIE,
  siteSession: 'persistent',
  args: [
    { name: 'query', positional: true, required: true, help: '搜索关键词' },
    { name: 'limit', type: 'int', default: 20, help: '返回笔记数（1-100）' },
  ],
  columns: [
    { key: 'rank', label: '#', max: 4 },
    { key: 'title', label: '标题', max: 40 },
    { key: 'author', label: '作者', max: 16 },
    { key: 'likes', label: '点赞', max: 8 },
    { key: 'published_at', label: '发布日期', max: 12 },
    { key: 'url', label: '链接', max: 56 },
  ],
  example: 'wpro xiaohongshu search "咖啡" --limit 10 --json',
  func: async (page, kwargs) => {
    // ── 风险确认 + 限速 ──
    await ensureConsent('xiaohongshu');
    const rateCheck = checkRateLimit('xiaohongshu');
    if (!rateCheck.allowed) {
      throw new CommandExecutionError(rateCheck.message, '可查看 ~/.webcli-pro/rate-limit-config.json 调整限制，或稍后重试');
    }

    const limit = parseLimit(kwargs.limit);
    const keyword = encodeURIComponent(String(kwargs.query ?? '').trim());
    if (!keyword) throw new ArgumentError('搜索关键词不能为空');

    await page.goto(`https://www.xiaohongshu.com/search_result?keyword=${keyword}&source=web_search_result_notes`);
    const waitResult = await page.evaluate(WAIT_FOR_CONTENT_JS);
    if (waitResult === 'login_wall') {
      throw new AuthRequiredError(
        'www.xiaohongshu.com',
        '小红书搜索结果被登录墙拦截，当前浏览器未登录或登录态已失效',
        '在浏览器中打开 https://www.xiaohongshu.com 完成登录（建议使用小号），然后重试',
      );
    }
    if (waitResult === 'captcha') {
      throw new CommandExecutionError(
        '小红书触发了安全验证/访问限制',
        '暂停自动化操作，稍后重试；必要时在浏览器中手动完成验证',
      );
    }

    // 先提取首屏（虚拟化瀑布流滚动后可能卸载首屏卡片）
    const initial = await page.evaluate(buildSearchExtractJs('www.xiaohongshu.com'));
    const payload = Array.isArray(initial) ? [...initial] : [];
    if (payload.length < limit) {
      await page.evaluate(buildScrollUntilJs(limit));
      await page.wait({ time: 0.5 });
      const scrolled = await page.evaluate(buildSearchExtractJs('www.xiaohongshu.com'));
      const seen = new Set(payload.map((item) => item.url).filter(Boolean));
      for (const item of Array.isArray(scrolled) ? scrolled : []) {
        if (item?.url && seen.has(item.url)) continue;
        if (item?.url) seen.add(item.url);
        payload.push(item);
        if (payload.length >= limit) break;
      }
    }
    if (waitResult === 'timeout' && !payload.length) {
      const bodyHint = await page.evaluate(`(document.body?.innerText || '').slice(0, 600)`).catch(() => '');
      if (/登录|扫码|验证码|验证/.test(bodyHint)) {
        throw new AuthRequiredError('www.xiaohongshu.com', '小红书页面要求登录或验证，未能加载搜索结果', '在浏览器中完成登录/验证后重试');
      }
      throw new EmptyResultError('xiaohongshu search', '等待搜索结果超时，未找到笔记卡片', '可能是页面结构变化或网络较慢，可在浏览器中查看页面状态后重试');
    }

    recordRequest('xiaohongshu');
    const rows = payload
      .filter((item) => item.title)
      .slice(0, limit)
      .map((item, i) => ({
        rank: i + 1,
        ...item,
        published_at: noteIdToDate(item.url),
      }));
    if (!rows.length) {
      if (payload.length) throw new EmptyResultError('xiaohongshu search', '搜索到卡片但未解析出标题（DOM 可能已更新）');
      throw new EmptyResultError('xiaohongshu search', '未获取到任何笔记（可能被风控降级或登录态失效）', '在浏览器中检查搜索页是否正常显示结果');
    }
    return {
      data: rows,
      columns: [
        { key: 'rank', label: '#', max: 4 },
        { key: 'title', label: '标题', max: 40 },
        { key: 'author', label: '作者', max: 16 },
        { key: 'likes', label: '点赞', max: 8 },
        { key: 'published_at', label: '发布日期', max: 12 },
        { key: 'url', label: '链接', max: 56 },
      ],
      rows,
      title: `小红书搜索: ${kwargs.query}（${rows.length} 条）`,
    };
  },
});
