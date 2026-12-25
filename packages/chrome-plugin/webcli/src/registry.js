import { ArgumentError } from './errors.js';

/**
 * 命令注册表：cli() / Strategy
 * 适配器唯一依赖的注册契约，不依赖 @jd/webcli。
 */
export const Strategy = Object.freeze({
  PUBLIC: 'public',       // 公开页面，无需登录（仍可用浏览器渲染）
  LOCAL: 'local',         // 本地/离线
  COOKIE: 'cookie',       // 需要浏览器登录态
  INTERCEPT: 'intercept', // 依赖网络请求拦截
  UI: 'ui',               // 依赖页面 UI 交互
});

const registry = new Map();

export function fullName(cmd) {
  return `${cmd.site}/${cmd.name}`;
}

export function cli(opts) {
  if (!opts || !opts.site || !opts.name) {
    throw new Error('cli(): site 和 name 必填');
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(opts.site) || !/^[a-zA-Z0-9_-]+$/.test(opts.name)) {
    throw new Error(`cli(): 非法的 site/name: ${opts.site}/${opts.name}`);
  }
  const access = opts.access ?? 'read';
  if (access !== 'read' && access !== 'write') {
    throw new Error(`cli(): ${opts.site}/${opts.name} 必须声明 access: 'read' | 'write'`);
  }
  if (typeof opts.func !== 'function') {
    throw new Error(`cli(): ${opts.site}/${opts.name} 缺少 func`);
  }
  const cmd = {
    site: opts.site,
    name: opts.name,
    aliases: Array.isArray(opts.aliases) ? opts.aliases : [],
    description: opts.description ?? '',
    access,
    example: opts.example ?? '',
    domain: opts.domain ?? '',
    strategy: opts.strategy ?? (opts.browser === false ? Strategy.PUBLIC : Strategy.COOKIE),
    browser: opts.browser !== false,
    navigateBefore: opts.navigateBefore ?? false,
    siteSession: opts.siteSession,
    windowMode: opts.windowMode,
    timeoutSeconds: opts.timeoutSeconds,
    args: opts.args ?? [],
    columns: opts.columns,
    func: opts.func,
    source: opts.source ?? '',
  };
  registry.set(fullName(cmd), cmd);
  for (const a of cmd.aliases) registry.set(`${cmd.site}/${a}`, cmd);
  return cmd;
}

export function getRegistry() {
  return registry;
}

export function getCommand(site, name) {
  return registry.get(`${site}/${name}`) ?? null;
}

export function listSites() {
  const map = new Map();
  for (const cmd of new Set(registry.values())) {
    if (!map.has(cmd.site)) map.set(cmd.site, []);
    map.get(cmd.site).push(cmd);
  }
  return map;
}

const RESERVED_FLAGS = new Set(['json', 'format', 'session', 'context', 'window', 'timeout', 'help', 'yes', 'debug', 'no-color']);

/** 校验/清洗命令参数：位置参数按 args 定义顺序映射，flag 同名覆盖 */
export function buildKwargs(cmd, positional, flags) {
  const kwargs = {};
  const defs = cmd.args ?? [];
  const pos = [...positional];

  // 1) 位置参数映射（支持 variadic 收集剩余）
  for (const def of defs) {
    if (!def.positional) continue;
    if (def.variadic) {
      const rest = pos.splice(0);
      if (!rest.length && def.required) throw new ArgumentError(`缺少必填位置参数 <${def.name}>${def.help ? `（${def.help}）` : ''}`);
      if (rest.length) kwargs[def.name] = rest;
      else if (def.default !== undefined) kwargs[def.name] = def.default;
    } else if (pos.length) {
      kwargs[def.name] = pos.shift();
    } else if (def.required) {
      throw new ArgumentError(`缺少必填位置参数 <${def.name}>${def.help ? `（${def.help}）` : ''}`);
    } else if (def.default !== undefined) {
      kwargs[def.name] = def.default;
    }
  }
  if (pos.length) {
    // 未声明为位置参数的剩余参数：尝试顺序填入未赋值的非位置定义
    for (const def of defs) {
      if (def.positional) continue;
      if (kwargs[def.name] === undefined && pos.length) kwargs[def.name] = pos.shift();
    }
    if (pos.length) {
      kwargs._ = pos;
    }
  }

  // 2) flag 覆盖（支持 def.alias / def.short）
  for (const [rawKey, rawVal] of Object.entries(flags)) {
    if (rawKey === '_') continue;
    const def = defs.find((d) => {
      if (d.name === rawKey) return true;
      const abs = [].concat(d.alias ?? [], d.short ?? []).map(String);
      return abs.includes(rawKey);
    });
    const key = def ? def.name : rawKey;
    let v = rawVal;
    if (def && (def.type === 'bool' || def.type === 'boolean') && typeof v === 'string') {
      v = v === 'true' || v === '1' || v === 'yes' || v === 'on';
    }
    if (def) {
      kwargs[key] = v;
    } else if (!RESERVED_FLAGS.has(rawKey)) {
      // 适配器未声明的 flag：仍透传，方便扩展参数
      kwargs[key] = v;
    }
  }
  for (const def of defs) {
    if (kwargs[def.name] === undefined && def.default !== undefined) kwargs[def.name] = def.default;
  }

  // 3) 类型强转
  for (const def of defs) {
    const v = kwargs[def.name];
    if (v === undefined || v === null) continue;
    if (def.type === 'int' || def.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new ArgumentError(`参数 ${def.name} 必须是数字，收到 ${JSON.stringify(v)}`);
      kwargs[def.name] = def.type === 'int' ? Math.trunc(n) : n;
    } else if (def.type === 'bool' || def.type === 'boolean') {
      kwargs[def.name] = v === true || v === 'true' || v === '1' || v === 'yes';
    } else if (def.type === 'list' && !Array.isArray(v)) {
      kwargs[def.name] = [v];
    }
  }
  return kwargs;
}
