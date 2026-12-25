#!/usr/bin/env node
/**
 * WebCli_PRO micro-daemon — CLI 与 Chrome 扩展之间的本地 HTTP + WebSocket 桥。
 *
 * 架构（与 WebCLI 浏览器桥接协议兼容）：
 *   CLI ──HTTP POST /command──▶ daemon ──WebSocket /ext──▶ Chrome 扩展 ──CDP──▶ 浏览器
 *   Chrome 扩展 ──WebSocket result──▶ daemon ──HTTP response──▶ CLI
 *
 * 安全设计：
 *   1. 只监听 127.0.0.1
 *   2. /command 等 HTTP 接口要求 X-OpenCLI 自定义头，并拒绝非 chrome-extension:// 的浏览器 Origin
 *   3. WebSocket /ext 仅接受无 Origin（本机进程）或 chrome-extension:// 的升级请求
 *   4. 请求体大小限制 8MB
 *
 * 生命周期：由 `wpro` 首次需要时自动拉起，常驻直到显式 `wpro daemon stop` / SIGTERM。
 */
import http from 'node:http';
import fs from 'node:fs';
import { DAEMON_PORT, VERSION, daemonPidFile, ensureHome } from './config.js';
import { acceptWebSocketUpgrade } from './ws-server.js';

const PORT = DAEMON_PORT;
const BODY_LIMIT = 8 * 1024 * 1024;
const LOG_BUFFER_SIZE = 300;
const startedAt = Date.now();

/** contextId -> { ws, contextId, extensionVersion, extensionCompatRange, lastSeenAt, connectedAt } */
const extensionProfiles = new Map();
/** commandId -> { resolve, reject, timer, contextId, action, dispatched } */
const pending = new Map();
const logs = [];
let commandResultUnknownCount = 0;

function pushLog(level, msg) {
  const entry = { level, msg: String(msg), ts: Date.now() };
  logs.push(entry);
  if (logs.length > LOG_BUFFER_SIZE) logs.shift();
  if (process.env.WPRO_DAEMON_VERBOSE === '1') {
    process.stderr.write(`[wpro-daemon ${level}] ${entry.msg}\n`);
  }
}

function activeProfiles() {
  return [...extensionProfiles.values()].filter((p) => !p.ws.closed);
}

function resolveRoute(contextId) {
  const requested = typeof contextId === 'string' && contextId.trim() ? contextId.trim() : undefined;
  if (requested) {
    const conn = extensionProfiles.get(requested);
    if (conn && !conn.ws.closed) return { connection: conn };
    return {
      errorCode: 'profile_disconnected',
      error: `Browser profile "${requested}" is not connected`,
      errorHint: '确认对应的 Chrome Profile 已安装并启用 WebCli_PRO / WebCLI 扩展',
    };
  }
  const profiles = activeProfiles();
  if (profiles.length === 0) {
    return {
      errorCode: 'extension_disconnected',
      error: 'No browser extension connected to daemon',
      errorHint: 'Chrome 中启用扩展：打开 chrome://extensions 加载 WebCli_PRO/extension 目录；或运行 wpro doctor 查看诊断',
    };
  }
  if (profiles.length === 1) return { connection: profiles[0] };
  return {
    errorCode: 'profile_required',
    error: `Multiple browser profiles connected (${profiles.map((p) => p.contextId).join(', ')}); specify --context <id>`,
    errorHint: `使用 --context <id> 指定 Profile，例如: wpro --context ${profiles[0].contextId} ...`,
  };
}

function registerExtensionConnection(ws, contextId) {
  const id = typeof contextId === 'string' && contextId.trim() ? contextId.trim() : 'default';
  const previous = extensionProfiles.get(id);
  const conn = {
    ws,
    contextId: id,
    extensionVersion: null,
    extensionCompatRange: null,
    lastSeenAt: Date.now(),
    connectedAt: Date.now(),
  };
  extensionProfiles.set(id, conn);
  if (previous && previous.ws !== ws && !previous.ws.closed) {
    pushLog('info', `[daemon] Replacing previous extension socket for profile ${id}`);
    previous.ws.close();
  }
  return conn;
}

function unregisterExtensionConnection(ws) {
  for (const [id, conn] of extensionProfiles.entries()) {
    if (conn.ws === ws) {
      extensionProfiles.delete(id);
      pushLog('info', `[daemon] Extension profile disconnected: ${id}`);
      for (const [pid, entry] of pending.entries()) {
        if (entry.contextId !== id) continue;
        clearTimeout(entry.timer);
        pending.delete(pid);
        if (entry.dispatched) {
          commandResultUnknownCount++;
          entry.reject(Object.assign(new Error('Extension disconnected before returning result'), { errorCode: 'command_result_unknown' }));
        } else {
          entry.reject(Object.assign(new Error('Extension disconnected before command dispatch'), { errorCode: 'extension_disconnected' }));
        }
      }
    }
  }
}

function jsonResponse(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > BODY_LIMIT) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleHttp(req, res) {
  const origin = req.headers.origin;
  if (origin && !origin.startsWith('chrome-extension://')) {
    jsonResponse(res, 403, { ok: false, error: 'Forbidden: cross-origin request blocked' });
    return;
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  // /ping: 扩展探活，无需自定义头
  if (req.method === 'GET' && pathname === '/ping') {
    const headers = {};
    if (origin && origin.startsWith('chrome-extension://')) headers['Access-Control-Allow-Origin'] = origin;
    jsonResponse(res, 200, { ok: true, product: 'webcli-pro' }, headers);
    return;
  }

  // 其余接口必须带 X-OpenCLI 头（浏览器简单请求无法附加，防 CSRF）
  if (!req.headers['x-opencli']) {
    jsonResponse(res, 403, { ok: false, error: 'Forbidden: missing X-OpenCLI header' });
    return;
  }

  if (req.method === 'GET' && pathname === '/status') {
    const requested = url.searchParams.get('contextId')?.trim() || undefined;
    const route = resolveRoute(requested);
    const profiles = activeProfiles().map((p) => ({
      contextId: p.contextId,
      extensionConnected: true,
      extensionVersion: p.extensionVersion ?? undefined,
      extensionCompatRange: p.extensionCompatRange ?? undefined,
      pending: [...pending.values()].filter((e) => e.contextId === p.contextId).length,
      lastSeenAt: p.lastSeenAt,
    }));
    const mem = process.memoryUsage();
    jsonResponse(res, 200, {
      ok: true,
      product: 'webcli-pro',
      pid: process.pid,
      uptime: (Date.now() - startedAt) / 1000,
      daemonVersion: VERSION,
      extensionConnected: !!route.connection,
      extensionVersion: route.connection?.extensionVersion ?? undefined,
      extensionCompatRange: route.connection?.extensionCompatRange ?? undefined,
      contextId: route.connection?.contextId ?? requested,
      profileRequired: route.errorCode === 'profile_required',
      profileDisconnected: route.errorCode === 'profile_disconnected',
      profiles,
      pending: pending.size,
      commandResultUnknown: commandResultUnknownCount,
      memoryMB: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      port: PORT,
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/logs') {
    const level = url.searchParams.get('level');
    jsonResponse(res, 200, { ok: true, logs: level ? logs.filter((l) => l.level === level) : logs });
    return;
  }

  if (req.method === 'DELETE' && pathname === '/logs') {
    logs.length = 0;
    jsonResponse(res, 200, { ok: true });
    return;
  }

  if (req.method === 'POST' && pathname === '/shutdown') {
    jsonResponse(res, 200, { ok: true, message: 'Shutting down' });
    setTimeout(() => shutdown(), 60);
    return;
  }

  if (req.method === 'POST' && pathname === '/command') {
    let body;
    try {
      body = JSON.parse(await readBody(req));
    } catch (err) {
      jsonResponse(res, err?.statusCode || 400, { ok: false, error: `Invalid JSON body: ${err.message}` });
      return;
    }
    if (!body || !body.id) {
      jsonResponse(res, 400, { ok: false, error: 'Missing command id' });
      return;
    }
    const route = resolveRoute(typeof body.contextId === 'string' ? body.contextId : undefined);
    if (!route.connection) {
      jsonResponse(res, route.errorCode === 'profile_required' ? 409 : 503, {
        id: body.id,
        ok: false,
        errorCode: route.errorCode,
        error: route.error,
        errorHint: route.errorHint,
      });
      return;
    }
    const timeoutMs = typeof body.timeout === 'number' && body.timeout > 0 ? body.timeout * 1000 : 120000;
    if (pending.has(body.id)) {
      jsonResponse(res, 409, { id: body.id, ok: false, error: 'Duplicate command id already pending; retry' });
      return;
    }
    try {
      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(body.id);
          reject(Object.assign(new Error(`Command timeout (${timeoutMs / 1000}s)`), { errorCode: 'command_timeout' }));
        }, timeoutMs);
        const entry = { contextId: route.connection.contextId, action: body.action || 'unknown', resolve, reject, timer, dispatched: false };
        pending.set(body.id, entry);
        try {
          route.connection.ws.send(JSON.stringify(body));
          entry.dispatched = true;
        } catch (err) {
          clearTimeout(timer);
          pending.delete(body.id);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
      jsonResponse(res, 200, result);
    } catch (err) {
      jsonResponse(res, err?.errorCode === 'command_timeout' ? 408 : 502, {
        ok: false,
        error: err instanceof Error ? err.message : 'Command failed',
        ...(err?.errorCode ? { errorCode: err.errorCode } : {}),
      });
    }
    return;
  }

  jsonResponse(res, 404, { ok: false, error: 'Not found' });
}

const httpServer = http.createServer((req, res) => {
  handleHttp(req, res).catch((err) => {
    try {
      jsonResponse(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
    } catch {
      res.end();
    }
  });
});

const wss = new (await import('node:events')).EventEmitter();
httpServer.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname !== '/ext') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }
  const origin = req.headers.origin;
  // 拒绝浏览器页面伪造扩展（真实 Chrome 扩展的 Origin 是 chrome-extension://<id>）
  if (origin && !origin.startsWith('chrome-extension://')) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  const conn = acceptWebSocketUpgrade(req, socket, head);
  if (!conn) return;
  wss.emit('connection', conn, req);
});

wss.on('connection', (conn) => {
  pushLog('info', '[daemon] Extension socket connected (awaiting hello)');
  let missedPongs = 0;
  const heartbeat = setInterval(() => {
    if (conn.closed) {
      clearInterval(heartbeat);
      return;
    }
    if (missedPongs >= 2) {
      pushLog('warn', '[daemon] Extension heartbeat lost, closing connection');
      clearInterval(heartbeat);
      conn.terminate();
      return;
    }
    missedPongs++;
    conn.sendFrame(0x9, Buffer.alloc(0));
  }, 15000);
  conn.on('close', () => {
    clearInterval(heartbeat);
    unregisterExtensionConnection(conn);
  });
  conn.on('pong', () => { missedPongs = 0; });
  conn.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'hello') {
      const registered = registerExtensionConnection(conn, msg.contextId);
      registered.extensionVersion = typeof msg.version === 'string' ? msg.version : null;
      registered.extensionCompatRange = typeof msg.compatRange === 'string' ? msg.compatRange : null;
      registered.lastSeenAt = Date.now();
      pushLog('info', `[daemon] Extension profile connected: ${registered.contextId} (v${registered.extensionVersion || '?'})`);
      return;
    }
    if (msg.type === 'log') {
      pushLog(msg.level === 'error' ? 'error' : msg.level === 'warn' ? 'warn' : 'info', `[ext] ${msg.msg}`);
      return;
    }
    const p = pending.get(msg.id);
    if (p) {
      clearTimeout(p.timer);
      pending.delete(msg.id);
      p.resolve(msg);
    }
  });
});

// 心跳 pong 事件：WsConnection 不直接暴露 pong，这里补丁式拦截 socket 原始帧
// （在 WsConnection 内 opcode 0xA 被忽略；心跳超时容忍 2 次 15s 已足够安全）

function shutdown() {
  for (const [, p] of pending) {
    clearTimeout(p.timer);
    p.reject(Object.assign(new Error('Daemon shutting down'), { errorCode: 'daemon_shutdown' }));
  }
  pending.clear();
  for (const conn of extensionProfiles.values()) conn.ws.close();
  extensionProfiles.clear();
  httpServer.close();
  try {
    fs.rmSync(daemonPidFile(), { force: true });
  } catch {
    /* ignore */
  }
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

httpServer.on('error', (err) => {
  pushLog('error', `[daemon] Server error: ${err.message}`);
  process.exit(1);
});

httpServer.listen(PORT, '127.0.0.1', () => {
  ensureHome();
  try {
    fs.writeFileSync(daemonPidFile(), String(process.pid) + '\n', 'utf8');
  } catch {
    /* ignore */
  }
  pushLog('info', `[daemon] WebCli_PRO daemon v${VERSION} listening on http://127.0.0.1:${PORT}`);
});
