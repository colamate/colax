import { cli, Strategy } from '../../src/registry.js';
import { detectLoginState, getDocTitle } from './_shared.js';

const HOME_URL = 'https://docs.qq.com/desktop/';

export const command = cli({
  site: 'qqdocs',
  name: 'status',
  aliases: ['whoami', 'login'],
  access: 'read',
  description: '检查腾讯文档登录态（不抛错，用于排查）',
  domain: 'docs.qq.com',
  strategy: Strategy.COOKIE,
  siteSession: 'persistent',
  args: [],
  example: 'wpro qqdocs status --json',
  func: async (page) => {
    await page.goto(HOME_URL, { settleMs: 1500 });
    await page.wait({ time: 1.0 });
    const st = await detectLoginState(page);
    const loggedIn = !st.loginWall;
    const title = await getDocTitle(page).catch(() => '');
    const data = {
      logged_in: loggedIn,
      url: st.url || HOME_URL,
      title,
      account: st.accountName || '',
      login_wall: !!st.loginWall,
      ...(loggedIn ? {} : { hint: '在浏览器中打开 https://docs.qq.com/desktop/ 登录（QQ/微信扫码，中英文界面均可），登录后重试' }),
    };
    return {
      data,
      text: [
        loggedIn ? '✓ 腾讯文档：已登录' : '✗ 腾讯文档：未登录或登录态已失效',
        `页面: ${data.url}`,
        ...(data.hint ? [`提示: ${data.hint}`] : []),
      ].join('\n'),
    };
  },
});
