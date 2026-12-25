import { cli, Strategy } from '../../src/registry.js';
import { ArgumentError, CommandExecutionError, EmptyResultError } from '../../src/errors.js';
import {
  parseDocTarget,
  docInfoFromUrl,
  waitForDoc,
  getDocTitle,
  extractDocContent,
  isCanvasDoc,
  extractDocContentViaClipboard,
  saveLastDoc,
  readLastDoc,
  assertLoggedIn,
} from './_shared.js';

function tablesToMarkdown(tables) {
  if (!tables?.length) return '';
  const parts = [];
  for (const t of tables) {
    const width = Math.max(t.headers.length, ...t.rows.map((r) => r.length));
    const pad = (r) => { const c = [...r]; while (c.length < width) c.push(''); return c; };
    const headers = pad(t.headers).map((h, i) => h || `col${i + 1}`);
    const lines = [
      '| ' + headers.join(' | ') + ' |',
      '| ' + headers.map(() => '---').join(' | ') + ' |',
      ...t.rows.map((r) => '| ' + pad(r).map((c) => String(c ?? '').replace(/\|/g, '\\|')).join(' | ') + ' |'),
    ];
    parts.push(lines.join('\n'));
  }
  return parts.join('\n\n');
}

export const command = cli({
  site: 'qqdocs',
  name: 'read',
  access: 'read',
  description: '读取腾讯文档内容（文档正文 / 表格）',
  domain: 'docs.qq.com',
  strategy: Strategy.COOKIE,
  siteSession: 'persistent',
  windowMode: 'foreground',
  args: [
    { name: 'target', positional: true, required: false, help: '腾讯文档 URL 或 ID（省略则读取上次打开的文档）' },
    { name: 'type', default: 'doc', choices: ['doc', 'sheet', 'slide', 'form', 'smartsheet', 'pdf'], help: '传入纯 ID 时的文档类型' },
  ],
  example: 'wpro qqdocs read "https://docs.qq.com/doc/xxxxxxxx" --json',
  func: async (page, kwargs) => {
    let url;
    let type = kwargs.type;
    if (kwargs.target) {
      const parsed = parseDocTarget(kwargs.target, kwargs.type);
      url = parsed.url;
      type = parsed.type;
    } else {
      const last = readLastDoc();
      if (!last?.url) throw new ArgumentError('请提供腾讯文档 URL/ID，或先运行 `wpro qqdocs open <url>`');
      url = last.url;
      type = last.type || type;
    }

    await page.goto(url, { settleMs: 1000 });
    const res = await waitForDoc(page, { timeoutMs: 12000 });
    if (res?.status === 'timeout') await assertLoggedIn(page);

    const resolvedUrl = res?.url || url;
    if (/\/sheet\//.test(resolvedUrl)) {
      await page.wait({ selector: '.excel-container canvas', timeoutMs: 5000 }).catch(() => {});
      await page.wait({ time: 0.6 });
    } else if (/\/doc\//.test(resolvedUrl)) {
      await page.wait({ selector: '.melo-page-container-view, [contenteditable="true"]', timeoutMs: 5000 }).catch(() => {});
      await page.wait({ time: 0.4 });
    }
    let content = await extractDocContent(page);
    const canvasDoc = await isCanvasDoc(page);
    // canvas 渲染的新版文档/表格：DOM 里只有工具栏文字，改用剪贴板方式读取正文
    if (canvasDoc) {
      try {
        const viaClip = await extractDocContentViaClipboard(page);
        const clipLonger = viaClip.text && viaClip.text.length >= (content?.text?.length || 0);
        const clipHasTables = (viaClip.tables || []).length > 0 && !(content?.tables || []).length;
        if (clipLonger || clipHasTables) content = viaClip;
      } catch { /* ignore，走下方兜底逻辑 */ }
    }
    if (!content || (!content.text && !content.markdown && !(content.tables || []).length)) {
      await page.wait({ time: 1.5 });
      content = await extractDocContent(page);
    }
    if (canvasDoc && (!content?.text || content.text.length < 120) && !(content?.tables || []).length) {
      try {
        const viaClip = await extractDocContentViaClipboard(page);
        if (viaClip.text && viaClip.text.length > (content?.text?.length || 0)) content = viaClip;
      } catch { /* ignore */ }
    }
    if (!content || (!content.text && !content.markdown && !(content.tables || []).length)) {
      await assertLoggedIn(page);
      throw new EmptyResultError(
        'qqdocs read',
        '未能提取到文档内容（可能文档为空、为画布/特殊类型，或页面结构已变化）',
        '可尝试 `wpro browser text` / `wpro browser html` 查看页面；表格类文档会优先使用 DOM 表格',
      );
    }

    const actual = docInfoFromUrl(res?.url || url);
    const finalType = actual.type || type;
    const title = await getDocTitle(page);
    const tables = content.tables || [];
    let markdown = content.markdown || content.text || '';
    if (finalType === 'sheet') {
      const tmd = tablesToMarkdown(tables);
      if (tmd) markdown = tmd;
      else if (content.text) markdown = content.text;
    }
    const text = content.text || '';
    saveLastDoc({ url: res?.url || url, doc_id: actual.id, type: finalType, title });

    const data = {
      url: res?.url || url,
      doc_id: actual.id,
      type: finalType,
      title,
      char_count: text.length,
      markdown_chars: markdown.length,
      editable: !!(content.editable || content.hasContentEditable),
      tables,
      text,
      markdown,
    };
    const body = markdown || text;
    const out = `# ${title || '腾讯文档'}\n\n> 类型: ${finalType} · 字符数: ${text.length} · 可编辑: ${data.editable ? '是' : '未知/否'}\n> 链接: ${data.url}\n\n${body}`;
    return { data, text: out };
  },
});
