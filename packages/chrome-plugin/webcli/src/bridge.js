import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DAEMON_URL,
  DAEMON_PORT,
  runtime,
  daemonLogFile,
  ensureHome,
  configFile,
  readJsonFile,
} from './config.js';
import { BrowserCommandError, classifyBrowserError } from './errors.js';

const OPENCLI_HEADERS = { 'X-OpenCLI': '1' };
let idCounter = 0;
let cachedStatus = null;
let cachedStatusAt = 0;

function genId() {
  return `wpro_${process.pid}_${Date.now()}_${++idCounter}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(pathname, { method = 'GET', body, timeout = 4000, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(`${DAEMON_URL}${pathname}`, {
      method,
      headers: { ...OPENCLI_HEADERS, ...headers },
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function ping(timeout = 1000) {
  try {
    const res = await request('/ping', { timeout });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchStatus({ timeout = 2000, fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && cachedStatus && now - cachedStatusAt < 1200) return cachedStatus;
  try {
    const res = await request('/status', { timeout });
    if (!res.ok) return null;
    const data = await res.json();
    cachedStatus = data;
    cachedStatusAt = now;
    return data;
  } catch {
    return null;
  }
}

export async function ensureDaemon() {
  if (await ping()) return { started: false, url: DAEMON_URL };
  ensureHome();
  const daemonScript = fileURLToPath(new URL('./daemon.js', import.meta.url));
  const logPath = daemonLogFile();
  let outFd = 'ignore';
  try {
    outFd = fs.openSync(logPath, 'a');
  } catch {
    outFd = 'ignore';
  }
  const child = spawn(process.execPath, [daemonScript], {
    detached: true,
    stdio: ['ignore', outFd, outFd],
    env: { ...process.env, WPRO_DAEMON_PORT: String(DAEMON_PORT) },
    cwd: process.cwd(),
  });
  child.unref();
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    await sleep(80);
    if (await ping(400)) return { started: true, url: DAEMON_URL, pid: child.pid };
  }
  throw new BrowserCommandError(
    `无法启动本地 bridge daemon（端口 ${DAEMON_PORT}）。请查看日志 ${logPath}`,
    'DAEMON_START_FAILED',
  );
}

export function getConfigContextId() {
  if (runtime.contextId) return runtime.contextId;
  const cfg = readJsonFile(configFile(), {});
  return cfg.contextId || undefined;
}

async function resolveContextId() {
  const explicit = runtime.contextId || getConfigContextId();
  if (explicit) return explicit;
  const st = await fetchStatus({ timeout: 1500 });
  if (!st) return undefined;
  if (st.contextId) return st.contextId;
  if (Array.isArray(st.profiles) && st.profiles.length === 1) return st.profiles[0].contextId;
  return undefined;
}

async function sendCommandRaw(action, params = {}, { retries = 4, timeoutSec } = {}) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const id = genId();
    const contextId = params.contextId ?? await resolveContextId();
    const command = {
      id,
      action,
      ...params,
      ...(contextId ? { contextId } : {}),
    };
    const secs = timeoutSec ?? 120;
    const httpTimeoutMs = Math.max(secs * 1000 + 5000, 15000);
    try {
      const res = await request('/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { ...command, timeout: command.timeout ?? secs },
        timeout: httpTimeoutMs,
      });
      let result;
      try {
        result = await res.json();
      } catch {
        throw new BrowserCommandError(`daemon 返回了非法响应（HTTP ${res.status}）`, 'BAD_DAEMON_RESPONSE');
      }
      if (!result.ok) {
        if (result.errorCode === 'command_result_unknown') {
          throw new BrowserCommandError(result.error || 'Browser command result is unknown', result.errorCode, result.errorHint || '');
        }
        if (/duplicate command id/i.test(result.error || '') && attempt < retries) {
          await sleep(120);
          continue;
        }
        const advice = classifyBrowserError(new Error(result.error || ''));
        if (advice.retryable && attempt < retries) {
          await sleep(advice.delayMs);
          continue;
        }
        throw new BrowserCommandError(result.error || 'Daemon command failed', result.errorCode || '', result.errorHint || '');
      }
      return result;
    } catch (err) {
      if (err instanceof BrowserCommandError) throw err;
      const isNetwork = err instanceof TypeError || err?.name === 'AbortError';
      if (isNetwork && attempt < retries) {
        await sleep(400);
        continue;
      }
      if (isNetwork) {
        throw new BrowserCommandError(
          `无法连接本地 bridge daemon（${DAEMON_URL}）：${err?.message || err}`,
          'DAEMON_UNAVAILABLE',
          '先运行 `wpro doctor` 检查 daemon 与扩展连接；或运行 `wpro daemon start`',
        );
      }
      throw err;
    }
  }
  throw new BrowserCommandError('sendCommand: 重试次数耗尽', 'RETRY_EXHAUSTED');
}

export async function sendCommand(action, params = {}, opts = {}) {
  const result = await sendCommandRaw(action, params, opts);
  return result.data;
}

export async function sendCommandFull(action, params = {}, opts = {}) {
  const result = await sendCommandRaw(action, params, opts);
  return { data: result.data, page: result.page };
}

export async function requestShutdown() {
  try {
    const res = await request('/shutdown', { method: 'POST', timeout: 3000 });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchLogs() {
  try {
    const res = await request('/logs', { timeout: 2000 });
    if (!res.ok) return [];
    const data = await res.json();
    return data.logs ?? [];
  } catch {
    return [];
  }
}
