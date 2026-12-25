import readline from 'node:readline';
import { consentFile, readJsonFile, writeJsonFile, runtime, ensureHome } from './config.js';
import { CliError } from './errors.js';

const DISCLAIMERS = {
  xiaohongshu:
    '⚠️  小红书适配器使用声明\n' +
    '\n' +
    '自动化访问小红书可能触发平台风控，导致：\n' +
    '  - 账号临时或永久封禁\n' +
    '  - IP 被限制访问\n' +
    '  - 搜索结果被降级或清空\n' +
    '\n' +
    'WebCli_PRO 内置速率限制（默认：间隔 ≥15s，每日 ≤30 次），但不能完全消除风险。\n' +
    '请勿使用主力账号进行高频操作。可在 ~/.webcli-pro/rate-limit-config.json 调整限制。\n',
};

export function hasConsent(site) {
  const data = readJsonFile(consentFile(), {});
  return Boolean(data?.[site]?.agreedAt);
}

export function grantConsent(site) {
  ensureHome();
  const data = readJsonFile(consentFile(), {});
  data[site] = { agreedAt: new Date().toISOString() };
  writeJsonFile(consentFile(), data);
}

export function revokeConsent(site) {
  const data = readJsonFile(consentFile(), {});
  delete data[site];
  writeJsonFile(consentFile(), data);
}

export function listConsent() {
  return readJsonFile(consentFile(), {});
}

/**
 * 首次使用敏感站点前确认风险声明。
 * - 已同意 → 直接通过
 * - 非交互环境（AI/管道）且未带 --yes / WPRO_YES=1 → 报错并提示 `wpro consent <site> --yes`
 */
export async function ensureConsent(site) {
  if (hasConsent(site)) return;
  const disclaimer = DISCLAIMERS[site] ?? `⚠️  使用 ${site} 适配器前请确认风险。\n`;
  if (runtime.yes) {
    grantConsent(site);
    return;
  }
  if (!process.stdin.isTTY) {
    throw new CliError(
      `${disclaimer}\n首次使用 ${site} 适配器需要确认。请在终端运行一次:\n  wpro consent ${site} --yes\n（或在命令中加 --yes / 设置 WPRO_YES=1）`,
      'CONSENT_REQUIRED',
      `wpro consent ${site} --yes`,
    );
  }
  process.stderr.write(disclaimer + '\n');
  const answer = await new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
    rl.question('输入 "yes" 确认知悉风险并继续: ', (a) => {
      rl.close();
      resolve(a);
    });
  });
  if (String(answer).trim().toLowerCase() !== 'yes') {
    throw new CliError('用户未确认，操作取消。', 'CONSENT_REQUIRED');
  }
  grantConsent(site);
  process.stderr.write('✓ 已记录确认，后续不再询问。\n\n');
}
