import { cli, Strategy } from '../../src/registry.js';
import { ArgumentError, CommandExecutionError } from '../../src/errors.js';
import {
  parseDocTarget,
  docInfoFromUrl,
  waitForDoc,
  getDocTitle,
  extractDocContent,
  appendToEditable,
  saveLastDoc,
  readLastDoc,
  assertLoggedIn,
} from './_shared.js';

export const command = cli({
  site: 'qqdocs',
  name: 'append',
  access: 'write',
  description: '向腾讯文档末尾追加文本（需要文档编辑权限）',
  domain: 'docs.qq.com',
  strategy: Strategy.UI,
  siteSession: 'persistent',
  args: [
    { name: 'target', positional: true, required: true, help: '腾讯文档 URL 或 ID' },
    { name: 'text', positional: true, variadic: true, required: true, help: '要追加的文本（多个位置参数以换行连接）' },
    { name: 'type', default: 'doc', choices: ['doc', 'sheet', 'slide', 'form', 'smartsheet', 'pdf'], help: '传入纯 ID 时的文档类型' },
  ],
  example: 'wpro qqdocs append "https://docs.qq.com/doc/xxxxxxxx" "第一行" "第二行"',
  func: async (page, kwargs) => {
    const { url, type } = parseDocTarget(kwargs.target, kwargs.type);
    const chunks = Array.isArray(kwargs.text) ? kwargs.text : [kwargs.text];
    const text = chunks.join('\n');
    if (!text.trim()) throw new ArgumentError('追加内容不能为空');

    await page.goto(url, { settleMs: 1000 });
    const res = await waitForDoc(page, { timeoutMs: 12000 });
    if (res?.status === 'timeout') await assertLoggedIn(page);

    let before = await extractDocContent(page);
    if (!before || (!before.text && !before.markdown)) {
      await page.wait({ time: 1.5 });
      before = await extractDocContent(page);
    }
    if (!before) throw new CommandExecutionError('无法读取文档当前状态');
    const beforeLen = before.text_length || 0;
    const hasEditable = !!(before.editable || before.hasContentEditable);
    if (!hasEditable) {
      const body = await page.evaluate(`(document.body?.innerText || '').slice(0, 400)`).catch(() => '');
      const reason = /只读|无编辑权限|没有编辑权限|申请权限|查看模式/.test(String(body))
        ? '当前账号对文档只有只读/查看权限'
        : '未找到可编辑区域（可能为只读文档、特殊类型或页面未完全加载）';
      throw new CommandExecutionError(`无法追加内容：${reason}`, '确认当前登录账号拥有编辑权限；电子表格/幻灯片暂不支持 append 文本');
    }

    const insertText = (beforeLen > 0 ? '\n' : '') + text;
    const appendResult = await appendToEditable(page, insertText);
    await page.wait({ time: 0.8 });

    let after = await extractDocContent(page).catch(() => null);
    if (!after) {
      await page.wait({ time: 1.0 });
      after = await extractDocContent(page).catch(() => null);
    }
    const afterLen = after?.text_length ?? 0;
    const tail = text.trim().replace(/\s+/g, ' ').slice(-12);
    const afterNorm = String(after?.text || '').replace(/\s+/g, ' ');
    const tailFound = tail ? afterNorm.includes(tail) || String(after?.markdown || '').replace(/\s+/g, ' ').includes(tail) : false;
    const verified = tailFound || afterLen > beforeLen;

    if (!verified) {
      throw new CommandExecutionError(
        '已尝试插入文本，但未检测到文档内容变化（可能编辑器未响应或保存失败）',
        '可在浏览器中查看文档确认；或检查账号是否有编辑权限',
      );
    }

    const actual = docInfoFromUrl(res?.url || url);
    const title = await getDocTitle(page);
    saveLastDoc({ url: res?.url || url, doc_id: actual.id, type: actual.type, title });

    const data = {
      url: res?.url || url,
      doc_id: actual.id,
      type: actual.type,
      title,
      appended_chars: text.length,
      inserted_chars: insertText.length,
      text_length_before: beforeLen,
      text_length_after: afterLen,
      verified,
      method: appendResult.method,
      editable: { tag: appendResult.tag, cls: appendResult.cls },
    };
    return {
      data,
      title: '',
      text: [
        `✓ 已向文档追加 ${text.length} 个字符（${appendResult.method}）`,
        `标题: ${title || '(未知)'}`,
        `URL : ${data.url}`,
        `内容长度: ${beforeLen} → ${afterLen}${verified ? '' : '（未验证到变化）'}`,
      ].join('\n'),
    };
  },
});
