/**
 * 小红书笔记详情适配器 — 打开笔记页并从 DOM 提取标题、正文、作者、互动数据、标签、图片、评论。
 * 同样遵守风险确认与限速（~/.webcli-pro/rate-limit-config.json）。
 */
import { cli, Strategy } from '../../src/registry.js';
import { ArgumentError, AuthRequiredError, CommandExecutionError, EmptyResultError } from '../../src/errors.js';
import { checkRateLimit, recordRequest } from '../../src/rate-limit.js';
import { ensureConsent } from '../../src/consent.js';
import { buildScrollUntilJs } from './search.js';

const WAIT_FOR_NOTE_JS = `
  new Promise((resolve) => {
    const detect = () => {
      const hasContent = document.querySelector('#detail-title, .note-content, #detail-desc, .note-detail-mask, .note-scroller, .media-container');
      const body = document.body?.innerText || '';
      if (/登录后查看|登录后查看更多|扫码登录|手机号登录/.test(body) && !hasContent) return 'login_wall';
      if (/安全验证|请输入验证码|操作频繁|访问受限|当前笔记暂时无法浏览/.test((document.title || '') + ' ' + body.slice(0, 600))) return 'blocked';
      if (hasContent) return 'content';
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

const EXTRACT_NOTE_JS = `(() => {
  const clean = (s) => String(s || '').replace(/[ \\t]+/g, ' ').replace(/\\n{2,}/g, '\\n').trim();
  const firstText = (selectors) => {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const t = clean(el.innerText || el.textContent || '');
      if (t) return t;
    }
    return '';
  };
  const title = firstText(['#detail-title', '.note-content .title', '.note-detail-mask .title', '.note-content .note-title']);
  const desc = firstText(['#detail-desc .note-text', '#detail-desc', '.note-content .desc', '.note-content .note-text', '.note-text']);
  const author = firstText(['.author-wrapper .username', '.author-container .name', '.author-wrapper .name', '.author-container .username', '.author-wrapper']);
  const date = firstText(['.bottom-container .date', '.note-content .date', '.note-detail-mask .date']);
  const likes = firstText(['.like-wrapper .count', '.interact-container .like-wrapper .count', '.note-content .like-wrapper .count', '.like-container .count']);
  const collects = firstText(['.collect-wrapper .count', '.interact-container .collect-wrapper .count', '.collect-container .count']);
  const commentsCount = firstText(['.chat-wrapper .count', '.interact-container .chat-wrapper .count', '.comment-container .count']);
  const tags = [];
  for (const a of document.querySelectorAll('#detail-desc a#hash-tag, .note-text a[href*="keyword="], .note-content a[href*="/search_result?keyword="]')) {
    const t = clean(a.innerText || a.textContent || '');
    if (t && !tags.includes(t)) tags.push(t);
  }
  const images = [];
  const pushImg = (u) => {
    if (!u || !/^https?:/i.test(u)) return;
    const cleanUrl = u.split('?')[0] === u ? u : u;
    if (!images.includes(cleanUrl)) images.push(cleanUrl);
  };
  for (const img of document.querySelectorAll('.swiper-slide img, .media-container img, .note-slider img, .img-container img')) {
    pushImg(img.currentSrc || img.src || img.getAttribute('data-src'));
  }
  const og = document.querySelector('meta[property="og:image"]');
  if (og && og.content) pushImg(og.content);
  const comments = [];
  for (const el of document.querySelectorAll('.comment-item .content, .parent-comment .content, .comment-item .note-text, .comments-container .list .content, .comment-item')) {
    const t = clean(el.innerText || el.textContent || '');
    if (t && t.length >= 2 && !comments.includes(t)) comments.push(t.slice(0, 500));
    if (comments.length >= 30) break;
  }
  const video = !!document.querySelector('.player-container video, video');
  let fallbackText = '';
  if (!title && !desc) {
    const root = document.querySelector('.note-detail-mask, #noteContainer, .note-container, .note-content');
    fallbackText = root ? clean(root.innerText || '').slice(0, 4000) : '';
  }
  return {
    url: location.href,
    page_title: document.title || '',
    title,
    desc,
    author,
    date,
    likes,
    collects,
    comments_count: commentsCount,
    tags,
    images,
    video,
    comments,
    fallbackText,
  };
})()`;

export function resolveNoteUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new ArgumentError('请提供笔记 URL 或 24 位笔记 ID');
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      if (!/(^|\.)xiaohongshu\.com$/i.test(u.hostname)) {
        throw new ArgumentError(`不是小红书链接: ${raw}`);
      }
      return u.href;
    } catch (e) {
      if (e instanceof ArgumentError) throw e;
      throw new ArgumentError(`无效的 URL: ${raw}`);
    }
  }
  const m = raw.match(/\/(?:explore|search_result|note|discovery\/item)\/([0-9a-f]{24})/i) || raw.match(/^([0-9a-f]{24})$/i);
  if (m) return `https://www.xiaohongshu.com/explore/${m[1]}`;
  throw new ArgumentError('无法识别的小红书笔记链接/ID（应为完整 URL 或 24 位十六进制 ID）');
}

export function noteIdFromUrl(url) {
  const m = String(url || '').match(/\/(?:explore|search_result|note|discovery\/item)\/([0-9a-f]{24})/i);
  return m ? m[1] : '';
}

export const command = cli({
  site: 'xiaohongshu',
  name: 'note',
  aliases: ['detail', 'read'],
  access: 'read',
  description: '读取小红书笔记详情（标题/正文/作者/互动/标签/评论）',
  domain: 'www.xiaohongshu.com',
  strategy: Strategy.COOKIE,
  siteSession: 'persistent',
  args: [
    { name: 'url', positional: true, required: true, help: '笔记 URL 或 24 位笔记 ID' },
    { name: 'comments', type: 'int', default: 20, help: '最多返回的评论条数' },
  ],
  example: 'wpro xiaohongshu note "https://www.xiaohongshu.com/explore/xxxxxxxxxxxxxxxxxxxxxxxx"',
  func: async (page, kwargs) => {
    await ensureConsent('xiaohongshu');
    const rateCheck = checkRateLimit('xiaohongshu');
    if (!rateCheck.allowed) {
      throw new CommandExecutionError(rateCheck.message, '可查看 ~/.webcli-pro/rate-limit-config.json 调整限制，或稍后重试');
    }
    const url = resolveNoteUrl(kwargs.url);
    const maxComments = Math.max(0, Math.min(100, Number(kwargs.comments) || 20));

    await page.goto(url, { settleMs: 1000 });
    const waitResult = await page.evaluate(WAIT_FOR_NOTE_JS);
    if (waitResult === 'login_wall') {
      throw new AuthRequiredError(
        'www.xiaohongshu.com',
        '小红书笔记页要求登录，当前浏览器未登录或登录态已失效',
        '在浏览器中打开 https://www.xiaohongshu.com 完成登录（建议使用小号），然后重试',
      );
    }
    if (waitResult === 'blocked') {
      throw new CommandExecutionError('小红书笔记不可访问（可能被风控、限流或笔记已删除）', '稍后重试，或换一条笔记链接');
    }

    // 滚动一次以触发评论/正文懒加载
    await page.evaluate(`(async () => { window.scrollBy(0, 600); await new Promise((r) => setTimeout(r, 600)); return true; })()`).catch(() => {});
    let raw = await page.evaluate(EXTRACT_NOTE_JS);
    if ((!raw?.title && !raw?.desc) && waitResult === 'timeout') {
      // 再等一会重试一次
      await page.wait({ time: 1.2 });
      raw = await page.evaluate(EXTRACT_NOTE_JS);
    }
    const hasAny = raw && (raw.title || raw.desc || raw.fallbackText);
    if (!hasAny) {
      if (waitResult === 'timeout') {
        const bodyHint = await page.evaluate(`(document.body?.innerText || '').slice(0, 600)`).catch(() => '');
        if (/登录|扫码|验证码|验证/.test(bodyHint)) {
          throw new AuthRequiredError('www.xiaohongshu.com', '小红书页面要求登录或验证，未能加载笔记内容', '在浏览器中完成登录/验证后重试');
        }
      }
      throw new EmptyResultError('xiaohongshu note', '未能提取笔记内容（DOM 可能更新或笔记不可见）', '可用 `wpro browser text` 查看页面文本');
    }

    recordRequest('xiaohongshu');
    const noteId = noteIdFromUrl(raw.url || url);
    const comments = (raw.comments || []).slice(0, maxComments);
    const tags = raw.tags || [];
    const mdLines = [];
    mdLines.push(`# ${raw.title || raw.page_title || '小红书笔记'}`);
    mdLines.push('');
    const metaParts = [];
    if (raw.author) metaParts.push(`作者: ${raw.author}`);
    if (raw.date) metaParts.push(`日期: ${raw.date}`);
    if (raw.likes) metaParts.push(`点赞: ${raw.likes}`);
    if (raw.collects) metaParts.push(`收藏: ${raw.collects}`);
    if (raw.comments_count) metaParts.push(`评论: ${raw.comments_count}`);
    if (metaParts.length) mdLines.push(`> ${metaParts.join(' · ')}`);
    mdLines.push('');
    mdLines.push(`链接: ${raw.url || url}`);
    mdLines.push('');
    const body = raw.desc || raw.fallbackText || '';
    if (body) {
      mdLines.push(body);
      mdLines.push('');
    }
    if (tags.length) {
      mdLines.push(tags.join(' '));
      mdLines.push('');
    }
    if (comments.length) {
      mdLines.push(`## 评论（${comments.length}/${raw.comments_count || comments.length}）`);
      mdLines.push('');
      comments.forEach((c, i) => mdLines.push(`${i + 1}. ${c.replace(/\n/g, ' ')}`));
      mdLines.push('');
    }
    const markdown = mdLines.join('\n').trim();

    const data = {
      url: raw.url || url,
      note_id: noteId,
      title: raw.title || raw.page_title || '',
      author: raw.author || '',
      date: raw.date || '',
      likes: raw.likes || '',
      collects: raw.collects || '',
      comments_count: raw.comments_count || '',
      desc: body,
      tags,
      images: raw.images || [],
      video: !!raw.video,
      comments,
      markdown,
    };
    return {
      data,
      text: markdown,
      title: '',
    };
  },
});
