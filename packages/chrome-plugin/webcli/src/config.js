import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const VERSION = '1.0.0';

/** 用户数据目录（与 @jd/webcli 的 ~/.webcli 完全隔离） */
export const HOME_DIR = process.env.WEBCLI_PRO_HOME || path.join(os.homedir(), '.webcli-pro');

/** 与 WebCLI 浏览器桥接协议保持兼容：默认同样监听 19825 */
export const DAEMON_PORT = parseInt(
  process.env.WPRO_DAEMON_PORT ?? process.env.OPENCLI_DAEMON_PORT ?? '19825',
  10,
);
export const DAEMON_HOST = '127.0.0.1';
export const DAEMON_URL = `http://${DAEMON_HOST}:${DAEMON_PORT}`;

export function ensureHome() {
  fs.mkdirSync(HOME_DIR, { recursive: true });
  return HOME_DIR;
}

export function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJsonFile(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function consentFile() {
  return path.join(HOME_DIR, 'consent.json');
}
export function rateLimitConfigFile() {
  return path.join(HOME_DIR, 'rate-limit-config.json');
}
export function rateLimitStateFile() {
  return path.join(HOME_DIR, 'rate-limit-state.json');
}
export function configFile() {
  return path.join(HOME_DIR, 'config.json');
}
export function daemonLogFile() {
  return path.join(HOME_DIR, 'daemon.log');
}
export function daemonPidFile() {
  return path.join(HOME_DIR, 'daemon.pid');
}

/** 全局运行选项（由 CLI 解析后写入） */
export const runtime = {
  json: false,
  format: 'auto', // auto | json | table | text | md
  contextId: process.env.WPRO_CONTEXT_ID || undefined,
  session: undefined,
  windowMode: process.env.WPRO_WINDOW || undefined,
  timeoutMs: 60000,
  yes: process.env.WPRO_YES === '1' || process.env.WPRO_YES === 'true',
  debug: process.env.WPRO_DEBUG === '1',
  color: process.stdout.isTTY && !process.env.NO_COLOR,
};
