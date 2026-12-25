import { VERSION, runtime, DAEMON_URL, HOME_DIR, ensureHome, readJsonFile, consentFile, rateLimitStateFile, rateLimitConfigFile } from './config.js';
import { loadAdapters, adaptersDir, loadErrors } from './discovery.js';
import { getRegistry, getCommand, listSites, buildKwargs, Strategy } from './registry.js';
import {
  CliError,
  ArgumentError,
  UsageError,
  BrowserCommandError,
} from './errors.js';
import {
  ping,
  fetchStatus,
  ensureDaemon,
  requestShutdown,
  fetchLogs,
} from './bridge.js';
import { Page } from './page.js';
import { runBrowser, BROWSER_HELP } from './commands/browser.js';
import { ensureConsent, grantConsent, revokeConsent, listConsent, hasConsent } from './consent.js';
import { checkRateLimit, getRateLimitConfig, resetRateLimit, recordRequest } from './rate-limit.js';
import {
  printJson,
  printTable,
  printKV,
  printError,
  printWarning,
  color,
  toJson,
} from './format.js';

const SITE_META = {
  baidu: { label: '百度搜索', desc: '百度网页搜索 / 热搜（公开页面，无需登录）' },
  qqdocs: { label: '腾讯文档', desc: '腾讯文档列表/打开/读取/创建/追加/搜索（需要浏览器登录态）' },
  xiaohongshu: { label: '小红书', desc: '小红书搜索/笔记详情（需要登录态，内置限速与风险确认）' },
};

const BOOLEAN_FLAGS = new Set([
  'json', 'j', 'yes', 'y', 'debug', 'help', 'h', 'version', 'V', 'no-color',
  'exact', 'js', 'blur', 'full', 'clear', 'submit', 'wait', 'no-wait', 'quiet',
  'force', 'all', 'raw', 'pretty', 'verbose', 'open', 'nowait', 'brief', 'concise',
  'headed', 'refresh', 'no-cache', 'reverse', 'include-links', 'new', 'dry-run',
]);
const SHORT_FLAGS = { h: 'help', V: 'version', y: 'yes', j: 'json' };
const REPEATABLE_FLAGS = new Set(['field']);

export function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (tok.startsWith('--') && tok.length > 2) {
      let key;
      let value;
      const eq = tok.indexOf('=');
      if (eq > 0) {
        key = tok.slice(2, eq);
        value = tok.slice(eq + 1);
      } else {
        key = tok.slice(2);
        const next = argv[i + 1];
        if (BOOLEAN_FLAGS.has(key) || next === undefined || (next.startsWith('-') && !/^-\d/.test(next) && next !== '-')) {
          value = true;
        } else {
          value = next;
          i++;
        }
      }
      if (REPEATABLE_FLAGS.has(key)) {
        if (!Array.isArray(flags[key])) flags[key] = [];
        flags[key].push(value);
      } else if (flags[key] !== undefined) {
        flags[key] = [].concat(flags[key], value);
      } else {
        flags[key] = value;
      }
      continue;
    }
    if (tok.startsWith('-') && tok.length >= 2 && !/^-\d/.test(tok)) {
      const short = tok.slice(1);
      const mapped = SHORT_FLAGS[short];
      if (mapped) {
        flags[mapped] = true;
      } else {
        // 未知短 flag：按布尔处理
        flags[short] = true;
      }
      continue;
    }
    positionals.push(tok);
  }
  return { positionals, flags };
}

function applyGlobals(flags) {
  if (flags.json) runtime.json = true;
  if (flags.debug) runtime.debug = true;
  if (flags.yes) runtime.yes = true;
  if (flags['no-color']) runtime.color = false;
  if (flags.context) runtime.contextId = String(flags.context);
  if (flags.session) runtime.session = String(flags.session);
  if (flags.window) runtime.windowMode = String(flags.window);
  if (flags.timeout !== undefined && flags.timeout !== true) {
    const ms = Number(flags.timeout);
    if (Number.isFinite(ms) && ms > 0) runtime.timeoutMs = ms;
  }
  if (flags.format === 'json') runtime.json = true;
}

function mainHelp() {
  const sites = listSites();
  const siteLines = [];
  for (const [site, cmds] of sites) {
    const meta = SITE_META[site] || { label: site, desc: (cmds[0]?.description || '').slice(0, 40) };
    const names = [...new Set(cmds.map((c) => c.name))].join(' | ');
    siteLines.push(`  ${color('bold', site.padEnd(14))} ${meta.desc}\n  ${' '.repeat(14)} ${color('gray', '命令: ' + names)}`);
  }
  return `
${color('bold', `WebCli_PRO v${VERSION}`)} — 浏览器自动化 CLI / AI 工具层（Chrome 扩展 + 本地 bridge daemon）

${color('cyan', '用法:')}
  wpro [选项] <站点> <命令> [参数...] [--flags]     调用站点适配器
  wpro [选项] browser [<session>] <动作> [参数...]  通用网页操控（表单/点击/输入/提取/截图等）

${color('cyan', '内置站点适配器:')}
${siteLines.join('\n')}

${color('cyan', '通用命令:')}
  browser --help                 查看全部通用网页操控动作
  list                           列出所有适配器与命令
  doctor                         诊断 daemon / 扩展 / 适配器状态
  daemon status|start|stop|logs  本地 bridge daemon 管理
  consent <site> [--yes]         确认站点风险声明（小红书首次使用需确认）
  consent list | consent revoke <site>
  rate-limit status|reset [site] 查看/重置适配器限速状态
  help [site|command]            帮助
  version                        版本号

${color('cyan', '常用全局选项:')}
  --json                输出 JSON（适合脚本 / AI 处理）
  --session <name>      会话名（默认 default；适配器默认使用站点名）
  --context <id>        指定浏览器 Profile（多 Profile 时使用）
  --window <mode>       foreground | background（自动化窗口模式）
  --timeout <ms>        超时时间
  --yes, -y             跳过确认提示（含风险声明）
  --debug               打印错误堆栈
  --no-color            关闭颜色输出

${color('cyan', '快速上手:')}
  wpro doctor
  wpro browser open https://example.com
  wpro browser state
  wpro browser forms
  wpro browser extract --full
  wpro baidu search "WebCli_PRO" --limit 5 --json
  wpro xiaohongshu search "咖啡" --limit 10 --json
`;
}

function cmdUsage(cmd) {
  const args = (cmd.args || []).map((a) => {
    if (a.positional) return a.required ? `<${a.name}>` : `[${a.name}]`;
    return `[--${a.name}${a.type && a.type !== 'bool' ? ' <' + a.type + '>' : ''}]`;
  });
  return `wpro ${cmd.site} ${cmd.name}${args.length ? ' ' + args.join(' ') : ''}`;
}

function siteHelp(site) {
  const cmds = [...new Set(getRegistry().values())].filter((c) => c.site === site);
  if (!cmds.length) return null;
  const meta = SITE_META[site] || { desc: '' };
  const lines = [
    '',
    `${color('bold', `wpro ${site}`)} — ${meta.desc || cmds[0].description}`,
    '',
    color('cyan', '命令:'),
  ];
  for (const cmd of cmds) {
    const aliases = cmd.aliases?.length ? color('gray', ` (别名: ${cmd.aliases.join(', ')})`) : '';
    lines.push(`  ${color('bold', cmd.name.padEnd(14))} ${cmd.description}${aliases}`);
    if (cmd.example) lines.push(`  ${' '.repeat(14)} ${color('gray', '示例: ' + cmd.example)}`);
  }
  lines.push('');
  lines.push(color('cyan', '选项: 任意命令加 --help 查看参数；--json 输出 JSON'));
  lines.push('');
  return lines.join('\n');
}

function commandHelp(cmd) {
  const lines = [
    '',
    `${color('bold', `wpro ${cmd.site} ${cmd.name}`)} — ${cmd.description}`,
    '',
    `${color('cyan', '用法:')} ${cmdUsage(cmd)}`,
  ];
  if (cmd.aliases?.length) lines.push(`${color('cyan', '别名:')} ${cmd.aliases.join(', ')}`);
  if (cmd.domain) lines.push(`${color('cyan', '站点:')} ${cmd.domain}`);
  lines.push(`${color('cyan', '访问:')} ${cmd.access === 'write' ? '写操作（会修改远端数据）' : '只读'} · ${color('cyan', '策略:')} ${cmd.strategy}${cmd.siteSession ? ' · siteSession=' + cmd.siteSession : ''}`);
  if (cmd.args?.length) {
    lines.push('', color('cyan', '参数:'));
    for (const a of cmd.args) {
      const flags = [a.positional ? '位置参数' : `--${a.name}`, a.type || '', a.required ? '必填' : a.default !== undefined ? `默认 ${a.default}` : ''].filter(Boolean).join(', ');
      lines.push(`  ${color('bold', a.name.padEnd(16))} ${a.help || ''} ${color('gray', `[${flags}]`)}`);
      if (a.choices) lines.push(`  ${' '.repeat(16)} 可选值: ${a.choices.join(' | ')}`);
    }
  }
  if (cmd.example) lines.push('', `${color('cyan', '示例:')}\n  ${cmd.example}`);
  lines.push('', `全局选项: --json --session <name> --context <id> --yes --timeout <ms> --debug`);
  lines.push('');
  return lines.join('\n');
}

/** 根据 cmd.columns 定义或数据推断列 */
function resolveColumns(cmd, rows) {
  if (cmd?.columns?.length) {
    return cmd.columns.map((c) => (typeof c === 'string' ? { key: c, label: c } : c));
  }
  if (Array.isArray(rows) && rows.length && typeof rows[0] === 'object' && rows[0] !== null) {
    return Object.keys(rows[0]).slice(0, 8).map((k) => ({ key: k, label: k }));
  }
  return [{ key: 'value', label: '结果', max: 100 }];
}

function renderAdapterResult(result, cmd) {
  const isEnvelope = result && typeof result === 'object' && !Array.isArray(result) && ('data' in result || 'rows' in result || 'text' in result);
  const payload = isEnvelope && 'data' in result ? result.data : result;

  if (runtime.json) {
    printJson(payload);
    return;
  }
  if (isEnvelope && typeof result.text === 'string') {
    process.stdout.write(result.text.endsWith('\n') ? result.text : result.text + '\n');
    if (result.rows?.length && result.columns?.length) printTable(result.columns, result.rows);
    return;
  }
  if (isEnvelope && result.columns && result.rows) {
    if (result.title) process.stdout.write(color('bold', result.title) + '\n');
    printTable(result.columns, result.rows);
    return;
  }
  if (Array.isArray(payload)) {
    const cols = resolveColumns(cmd, payload);
    const rows = typeof payload[0] === 'object' && payload[0] !== null && !Array.isArray(payload[0])
      ? payload
      : payload.map((v) => ({ value: typeof v === 'string' ? v : JSON.stringify(v) }));
    printTable(cols, rows);
    return;
  }
  if (payload && typeof payload === 'object') {
    if (result?.title) process.stdout.write(color('bold', result.title) + '\n');
    const pairs = Object.entries(payload)
      .filter(([k]) => !(isEnvelope && ['columns', 'rows'].includes(k)))
      .map(([k, v]) => [k, typeof v === 'object' && v !== null ? (Array.isArray(v) ? `[${v.length} items] ` : '') + JSON.stringify(v).slice(0, 120) : String(v)]);
    if (pairs.length) printKV(pairs);
    return;
  }
  process.stdout.write(String(payload ?? '') + '\n');
}

async function runSiteCommand(site, name, rest, flags) {
  const cmd = getCommand(site, name);
  if (!cmd) {
    const cmds = [...new Set(getRegistry().values())].filter((c) => c.site === site);
    if (!cmds.length) throw new UsageError(`未找到站点适配器: ${site}`);
    const names = cmds.map((c) => c.name);
    throw new UsageError(`站点 ${site} 不存在命令 "${name}"。可用命令: ${names.join(', ')}`);
  }
  if (flags.help) {
    process.stdout.write(commandHelp(cmd));
    return;
  }
  const kwargs = buildKwargs(cmd, rest, flags);

  const session = flags.session || runtime.session || cmd.site;
  const page = new Page(session, {
    surface: 'adapter',
    siteSession: cmd.siteSession,
    windowMode: cmd.windowMode || flags.window || runtime.windowMode,
    contextId: flags.context || runtime.contextId,
    timeoutSec: cmd.timeoutSeconds,
  });

  const result = await cmd.func(page, kwargs);
  renderAdapterResult(result, cmd);
}

function printDaemonStatus(st) {
  if (!st) {
    process.stdout.write(`${color('yellow', '●')} daemon 未运行（${DAEMON_URL}）\n`);
    process.stdout.write(color('dim', '运行 `wpro daemon start` 或直接执行任意浏览器命令会自动拉起\n'));
    return;
  }
  if (runtime.json) {
    printJson(st);
    return;
  }
  const extOk = !!st.extensionConnected;
  printKV([
    ['状态', color('green', '● 运行中') + `  ${DAEMON_URL}`],
    ['PID', String(st.pid ?? '-')],
    ['版本', `daemon ${st.daemonVersion || '?'}` + (st.extensionVersion ? ` · 扩展 v${st.extensionVersion}` : '')],
    ['扩展连接', extOk ? color('green', '✓ 已连接') + (st.contextId ? `  (contextId=${st.contextId})` : '') : color('red', '✗ 未连接')],
    ['Profiles', st.profiles?.length ? st.profiles.map((p) => `${p.contextId}${p.extensionVersion ? '@' + p.extensionVersion : ''}`).join(', ') : color('dim', '(无)')],
    ['运行时长', st.uptime != null ? `${Math.round(st.uptime)}s` : '-'],
    ['内存', st.memoryMB != null ? `${st.memoryMB} MB` : '-'],
    ['待处理命令', String(st.pending ?? 0)],
  ]);
  if (!extOk) {
    process.stdout.write('\n' + color('yellow', '扩展未连接。请确认：') + '\n');
    process.stdout.write('  1. Chrome 已打开并加载了扩展（chrome://extensions → 加载已解压的扩展程序 → WebCli_PRO/extension）\n');
    process.stdout.write('  2. 当前 daemon 端口为 ' + (st.port ?? '?') + '；若使用 WebCli_PRO 扩展，请确认其连接端口一致\n');
  }
}

async function cmdDaemon(sub, flags) {
  switch (sub || 'status') {
    case 'status': {
      const st = await fetchStatus({ fresh: true });
      printDaemonStatus(st);
      return;
    }
    case 'start': {
      const r = await ensureDaemon();
      const st = await fetchStatus({ fresh: true });
      if (runtime.json) printJson({ started: r.started, url: r.url, status: st });
      else process.stdout.write(`${color('green', '✓')} daemon ${r.started ? '已启动' : '已在运行'} (${r.url})\n`), printDaemonStatus(st);
      return;
    }
    case 'stop': {
      const ok = await requestShutdown();
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline && (await ping(300))) await new Promise((r) => setTimeout(r, 100));
      if (runtime.json) printJson({ stopped: ok });
      else process.stdout.write(ok ? `${color('green', '✓')} daemon 已停止\n` : `${color('yellow', '●')} daemon 未在运行\n`);
      return;
    }
    case 'restart': {
      await requestShutdown().catch(() => {});
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline && (await ping(300))) await new Promise((r) => setTimeout(r, 100));
      const r = await ensureDaemon();
      const st = await fetchStatus({ fresh: true });
      if (runtime.json) printJson({ started: r.started, url: r.url, status: st });
      else process.stdout.write(`${color('green', '✓')} daemon 已重启 (${r.url})\n`), printDaemonStatus(st);
      return;
    }
    case 'logs': {
      const logs = await fetchLogs();
      if (runtime.json) {
        printJson(logs);
        return;
      }
      for (const l of logs) {
        const ts = new Date(l.ts).toLocaleTimeString();
        const lvl = l.level === 'error' ? color('red', 'ERR') : l.level === 'warn' ? color('yellow', 'WRN') : color('gray', 'INF');
        process.stdout.write(`${color('gray', ts)} ${lvl} ${l.msg}\n`);
      }
      if (!logs.length) process.stdout.write(color('dim', '(无日志)\n'));
      return;
    }
    default:
      throw new UsageError(`未知 daemon 子命令: ${sub}（支持 status/start/stop/restart/logs）`);
  }
}

async function cmdDoctor(flags) {
  const checks = [];
  const add = (name, ok, detail = '', hint = '') => checks.push({ name, ok, detail, hint });

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  add('Node.js', nodeMajor >= 20, `v${process.versions.node}` + (nodeMajor < 20 ? '（需要 >= 20）' : ''));

  const alive = await ping(1500);
  add('Bridge daemon', alive, alive ? DAEMON_URL : `未运行 (${DAEMON_URL})`, '执行 `wpro daemon start` 启动');
  let st = null;
  if (alive) {
    st = await fetchStatus({ fresh: true, timeout: 2500 });
    add('daemon /status', !!st, st ? `v${st.daemonVersion || '?'} pid=${st.pid}` : '无法读取 /status');
  }
  if (st) {
    add('Chrome 扩展连接', !!st.extensionConnected, st.extensionConnected ? `contextId=${st.contextId}${st.extensionVersion ? ' · v' + st.extensionVersion : ''}` : '扩展未连接', '在 chrome://extensions 加载 WebCli_PRO/extension（或现有 WebCLI 扩展）');
  }

  const reg = getRegistry();
  const sites = listSites();
  add('站点适配器', sites.size > 0, `${sites.size} 个站点 / ${new Set(reg.values()).size} 条命令` + (loadErrors.length ? `（${loadErrors.length} 个加载失败）` : ''), '查看 WPRO_DEBUG=1 wpro list');
  add('适配器目录', true, adaptersDir());
  add('用户数据目录', true, HOME_DIR);

  for (const site of ['xiaohongshu']) {
    if (!sites.has(site)) continue;
    const agreed = hasConsent(site);
    add(`${site} 风险确认`, true, agreed ? '已确认' : '未确认（首次使用会提示）', `wpro consent ${site} --yes`);
    if (agreed) {
      const rl = checkRateLimit(site);
      const cfg = getRateLimitConfig(site);
      add(`${site} 限速`, true, rl.allowed ? `可调用（间隔 ${cfg.minIntervalMs / 1000}s / 每日 ${cfg.dailyLimit} 次）` : `冷却中：${rl.message}`);
    }
  }

  for (const e of loadErrors) add('适配器加载失败', false, `${e.file}: ${e.error}`);

  if (runtime.json) {
    printJson({ checks, status: st, adaptersDir: adaptersDir(), homeDir: HOME_DIR });
  } else {
    process.stdout.write(`${color('bold', 'WebCli_PRO doctor')}\n\n`);
    for (const c of checks) {
      const icon = c.ok ? color('green', '✓') : color('red', '✗');
      process.stdout.write(`  ${icon} ${c.name.padEnd(18)} ${c.detail || ''}\n`);
      if (!c.ok && c.hint) process.stdout.write(`     ${color('dim', '↳ ' + c.hint)}\n`);
    }
    process.stdout.write('\n');
    if (!alive || !st?.extensionConnected) {
      process.stdout.write(color('yellow', '存在未就绪项：需先启动 daemon 并连接 Chrome 扩展后才能执行浏览器命令。\n'));
    } else {
      process.stdout.write(color('green', '一切就绪，可以开始使用 wpro。\n'));
    }
  }
  process.exitCode = (!alive || !st?.extensionConnected) ? 1 : 0;
}

function cmdList(flags) {
  const reg = getRegistry();
  const sites = listSites();
  if (flags.help) {
    process.stdout.write('用法: wpro list [--json]\n列出全部站点适配器与命令。\n');
    return;
  }
  if (runtime.json) {
    const out = {};
    for (const [site, cmds] of sites) {
      out[site] = [...new Set(cmds)].map((c) => ({
        name: c.name, aliases: c.aliases, description: c.description, access: c.access,
        strategy: c.strategy, siteSession: c.siteSession, domain: c.domain, example: c.example,
        args: c.args.map((a) => ({ name: a.name, positional: !!a.positional, required: !!a.required, type: a.type, default: a.default, help: a.help })),
      }));
    }
    printJson({ sites: out, loadErrors });
    return;
  }
  if (!sites.size) {
    process.stdout.write(color('dim', '(没有已注册的适配器)\n'));
    return;
  }
  for (const [site, cmds] of sites) {
    const meta = SITE_META[site];
    process.stdout.write(`${color('bold', site)}  ${meta?.desc || ''}\n`);
    printTable(
      [
        { key: 'name', label: '命令', max: 16 },
        { key: 'access', label: '访问', max: 6 },
        { key: 'description', label: '说明', max: 48 },
        { key: 'example', label: '示例', max: 60 },
      ],
      [...new Set(cmds)].map((c) => ({ name: c.name, access: c.access === 'write' ? 'write' : 'read', description: c.description, example: c.example })),
    );
    process.stdout.write('\n');
  }
  if (loadErrors.length && runtime.debug) {
    for (const e of loadErrors) printWarning(`适配器加载失败: ${e.file}: ${e.error}`);
  }
}

async function cmdConsent(args, flags) {
  const sub = args[0];
  if (!sub || sub === 'list' || sub === 'status') {
    const data = listConsent();
    if (runtime.json) { printJson(data); return; }
    const rows = Object.entries(data).map(([site, v]) => ({ site, agreedAt: v.agreedAt || '' }));
    if (!rows.length) process.stdout.write(color('dim', '(尚未确认任何站点风险声明)\n'));
    else printTable([{ key: 'site', label: '站点' }, { key: 'agreedAt', label: '确认时间' }], rows);
    return;
  }
  if (sub === 'revoke') {
    const site = args[1];
    if (!site) throw new ArgumentError('用法: wpro consent revoke <site>');
    revokeConsent(site);
    process.stdout.write(`${color('green', '✓')} 已撤销 ${site} 的风险确认\n`);
    return;
  }
  if (sub === 'grant') {
    const site = args[1];
    if (!site) throw new ArgumentError('用法: wpro consent grant <site>');
    grantConsent(site);
    process.stdout.write(`${color('green', '✓')} 已记录 ${site} 风险确认\n`);
    return;
  }
  // consent <site> [--yes]
  await ensureConsent(sub);
  process.stdout.write(`${color('green', '✓')} 已确认 ${sub} 风险声明\n`);
}

function cmdRateLimit(args, flags) {
  const sub = args[0] || 'status';
  if (sub === 'reset') {
    const site = args[1];
    resetRateLimit(site);
    process.stdout.write(`${color('green', '✓')} 已重置限速状态${site ? '（' + site + '）' : ''}\n`);
    return;
  }
  if (sub === 'check') {
    const site = args[1];
    if (!site) throw new ArgumentError('用法: wpro rate-limit check <site>');
    const r = checkRateLimit(site);
    if (runtime.json) { printJson(r); return; }
    process.stdout.write(r.allowed ? `${color('green', '✓')} 允许调用\n` : `${color('yellow', '⚠')} ${r.message}\n`);
    return;
  }
  if (sub === 'record') {
    const site = args[1];
    if (!site) throw new ArgumentError('用法: wpro rate-limit record <site>');
    recordRequest(site);
    process.stdout.write(`${color('green', '✓')} 已记录一次调用（${site}）\n`);
    return;
  }
  const state = readJsonFile(rateLimitStateFile(), {});
  const today = new Date().toISOString().slice(0, 10);
  const rows = [];
  for (const [site, cmds] of listSites()) {
    const cfg = getRateLimitConfig(site);
    const s = state[site] || {};
    rows.push({
      site,
      minIntervalMs: cfg.minIntervalMs,
      dailyLimit: cfg.dailyLimit,
      todayCount: s.date === today ? s.count || 0 : 0,
      lastAt: s.lastAt ? new Date(s.lastAt).toLocaleString() : '-',
      commands: [...new Set(cmds)].length,
    });
  }
  if (runtime.json) { printJson({ configFile: rateLimitConfigFile(), stateFile: rateLimitStateFile(), rows }); return; }
  printTable(
    [
      { key: 'site', label: '站点' },
      { key: 'minIntervalMs', label: '最小间隔(ms)' },
      { key: 'dailyLimit', label: '每日上限' },
      { key: 'todayCount', label: '今日已用' },
      { key: 'lastAt', label: '上次调用' },
    ],
    rows,
  );
  process.stdout.write(color('dim', `\n配置文件: ${rateLimitConfigFile()}（可覆盖 minIntervalMs / dailyLimit）\n`));
}

async function cmdVersion() {
  const st = await fetchStatus({ timeout: 1000 });
  if (runtime.json) {
    printJson({ version: VERSION, daemon: st || null });
    return;
  }
  process.stdout.write(`WebCli_PRO ${VERSION}\n`);
  if (st) process.stdout.write(color('dim', `daemon: ${st.daemonVersion || '?'} (pid ${st.pid}) · 扩展: ${st.extensionConnected ? '已连接' : '未连接'}\n`));
}

export async function runCli(argv) {
  await loadAdapters();
  const { positionals, flags } = parseArgs(argv);
  applyGlobals(flags);

  if (flags.version || positionals[0] === 'version') {
    await cmdVersion();
    return;
  }
  if (!positionals.length) {
    process.stdout.write(mainHelp());
    return;
  }
  const first = positionals[0];

  if (first === 'help') {
    await runCli([...positionals.slice(1), '--help'], flags);
    return;
  }
  if (flags.help && !['browser', 'daemon', 'doctor', 'list', 'consent', 'rate-limit'].includes(first)) {
    // wpro <site> --help / wpro <site> <cmd> --help
    const reg = getRegistry();
    const siteExists = [...reg.values()].some((c) => c.site === first);
    if (siteExists) {
      if (positionals[1]) {
        const cmd = getCommand(first, positionals[1]);
        if (cmd) { process.stdout.write(commandHelp(cmd)); return; }
      }
      process.stdout.write(siteHelp(first) || mainHelp());
      return;
    }
  }

  switch (first) {
    case 'browser':
    case 'b': {
      if (flags.help || positionals.length === 1) {
        process.stdout.write(BROWSER_HELP);
        return;
      }
      await runBrowser(positionals.slice(1), flags);
      return;
    }
    case 'daemon': {
      if (flags.help) { process.stdout.write('用法: wpro daemon status|start|stop|restart|logs [--json]\n'); return; }
      await cmdDaemon(positionals[1], flags);
      return;
    }
    case 'doctor': {
      await cmdDoctor(flags);
      return;
    }
    case 'list':
    case 'sites': {
      cmdList(flags);
      return;
    }
    case 'consent': {
      if (flags.help) { process.stdout.write('用法: wpro consent <site> [--yes] | wpro consent list | wpro consent revoke <site>\n'); return; }
      await cmdConsent(positionals.slice(1), flags);
      return;
    }
    case 'rate-limit':
    case 'ratelimit': {
      cmdRateLimit(positionals.slice(1), flags);
      return;
    }
    default:
      break;
  }

  // 站点适配器命令
  const reg = getRegistry();
  const sites = listSites();
  if (sites.has(first)) {
    if (flags.help) { process.stdout.write(siteHelp(first) || mainHelp()); return; }
    const cmdName = positionals[1];
    if (!cmdName) {
      process.stdout.write(siteHelp(first) || mainHelp());
      return;
    }
    await runSiteCommand(first, cmdName, positionals.slice(2), flags);
    return;
  }

  // 未知命令
  const allSites = [...sites.keys()].join(', ');
  const suggestion = suggestSite(first, [...sites.keys()]);
  throw new UsageError(
    `未知命令或站点: ${first}`,
    `可用站点: ${allSites || '(无)'}。运行 \`wpro --help\` 查看帮助` + (suggestion ? `；你是否想输入 ${suggestion}？` : ''),
  );
}

function suggestSite(input, candidates) {
  let best = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    const d = levenshtein(input.toLowerCase(), c.toLowerCase());
    if (d < bestDist) { bestDist = d; best = c; }
  }
  return best && bestDist <= Math.max(2, Math.floor(input.length / 2)) ? best : null;
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

export { printError, mainHelp };
