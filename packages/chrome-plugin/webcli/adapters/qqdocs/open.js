import { cli, Strategy } from '../../src/registry.js';
import { parseDocTarget, docInfoFromUrl, waitForDoc, getDocTitle, saveLastDoc, assertLoggedIn } from './_shared.js';

export const command = cli({
  site: 'qqdocs',
  name: 'open',
  access: 'read',
  description: '打开腾讯文档并检测登录态/文档标题',
  domain: 'docs.qq.com',
  strategy: Strategy.COOKIE,
  siteSession: 'persistent',
  args: [
    { name: 'target', positional: true, required: true, help: '腾讯文档 URL 或文档 ID' },
    { name: 'type', default: 'doc', choices: ['doc', 'sheet', 'slide', 'form', 'smartsheet', 'pdf'], help: '传入纯 ID 时的文档类型' },
  ],
  example: 'wpro qqdocs open "https://docs.qq.com/doc/xxxxxxxx"',
  func: async (page, kwargs) => {
    const { url, type } = parseDocTarget(kwargs.target, kwargs.type);
    await page.goto(url, { settleMs: 1000 });
    const res = await waitForDoc(page, { timeoutMs: 12000 });
    if (res?.status === 'timeout') {
      await assertLoggedIn(page);
    }
    const actual = docInfoFromUrl(res?.url || url);
    const title = await getDocTitle(page);
    const loaded = res?.status === 'content';
    saveLastDoc({ url: res?.url || url, doc_id: actual.id, type: actual.type, title });
    const data = {
      url: res?.url || url,
      doc_id: actual.id,
      type: actual.type,
      title,
      loaded,
      status: res?.status || 'unknown',
    };
    return {
      data,
      text: [
        `标题: ${data.title || '(未读取到标题)'}`,
        `URL : ${data.url}`,
        `类型: ${data.type} · 文档ID: ${data.doc_id || '-'} · 加载: ${data.loaded ? '成功' : data.status}`,
      ].join('\n'),
      title: '',
    };
  },
});
