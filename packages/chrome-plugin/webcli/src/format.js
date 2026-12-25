import { runtime } from './config.js';

const COLORS = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m',
};

export function color(name, text) {
  if (!runtime.color) return String(text);
  const code = COLORS[name];
  return code ? `${code}${text}${COLORS.reset}` : String(text);
}

export function toJson(value) {
  return JSON.stringify(value, null, 2);
}

export function printJson(value) {
  process.stdout.write(toJson(value) + '\n');
}

function displayWidth(str) {
  let w = 0;
  for (const ch of String(str)) {
    const code = ch.codePointAt(0);
    if (code >= 0x1100 && (code <= 0x115f || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f) || (code >= 0xff00 && code <= 0xff60) || (code >= 0xffe0 && code <= 0xffe6))) w += 2;
    else w += 1;
  }
  return w;
}

function truncateDisplay(str, max) {
  const s = String(str ?? '').replace(/\r?\n/g, ' ⏎ ');
  if (max <= 0 || displayWidth(s) <= max) return s;
  let out = '';
  let w = 0;
  for (const ch of s) {
    const cw = displayWidth(ch);
    if (w + cw > max - 1) break;
    out += ch;
    w += cw;
  }
  return out + '…';
}

function padDisplay(str, width) {
  const w = displayWidth(str);
  return w >= width ? str : str + ' '.repeat(width - w);
}

/** 渲染 ASCII 表格；rows 可为对象数组（配合 columns=[{key,label,max}]）或二维数组 + headers */
export function renderTable(columns, rows, { maxWidth } = {}) {
  const cols = columns.map((c) => (typeof c === 'string' ? { key: c, label: c, width: 0 } : c));
  const totalWidth = maxWidth ?? Math.max(60, (process.stdout.columns || 100) - 2);
  const cellTexts = rows.map((row) =>
    cols.map((c, i) => {
      const v = Array.isArray(row) ? row[i] : row?.[c.key];
      return String(v ?? '').replace(/\r?\n/g, ' ⏎ ');
    }),
  );
  const widths = cols.map((c, i) => {
    const headerW = displayWidth(c.label ?? c.key);
    const contentW = cellTexts.reduce((m, r) => Math.max(m, displayWidth(r[i])), 0);
    let w = Math.min(Math.max(headerW, contentW), c.max ?? 60);
    if (c.max) w = Math.min(w, c.max);
    return w;
  });
  // 若总宽超限，按比例压缩最长列
  const sep = 2;
  while (widths.reduce((a, b) => a + b, 0) + sep * cols.length > totalWidth) {
    let idx = 0;
    for (let i = 1; i < widths.length; i++) if (widths[i] > widths[idx]) idx = i;
    if (widths[idx] <= 8) break;
    widths[idx] -= 1;
  }
  const header = cols.map((c, i) => color('bold', padDisplay(truncateDisplay(c.label ?? c.key, widths[i]), widths[i]))).join('  ');
  const divider = widths.map((w) => color('gray', '─'.repeat(w))).join('  ');
  const lines = [header, divider];
  for (const r of cellTexts) {
    lines.push(r.map((t, i) => padDisplay(truncateDisplay(t, widths[i]), widths[i])).join('  '));
  }
  return lines.join('\n');
}

export function printTable(columns, rows, opts) {
  if (!rows || rows.length === 0) {
    process.stdout.write(color('dim', '(无结果)') + '\n');
    return;
  }
  process.stdout.write(renderTable(columns, rows, opts) + '\n');
}

export function printKV(pairs, { indent = '' } = {}) {
  const width = Math.max(0, ...pairs.map(([k]) => displayWidth(k)));
  for (const [k, v] of pairs) {
    process.stdout.write(`${indent}${color('cyan', padDisplay(k, width))}  ${v}\n`);
  }
}

export function printError(err) {
  const msg = err?.message || String(err);
  process.stderr.write(`${color('red', '✗')} ${msg}\n`);
  if (err?.hint) process.stderr.write(`${color('dim', '  ↳ ' + err.hint)}\n`);
  if (runtime.debug && err?.stack) process.stderr.write(color('gray', err.stack) + '\n');
}

export function printWarning(msg) {
  process.stderr.write(`${color('yellow', '⚠')} ${msg}\n`);
}

export function printSuccess(msg) {
  process.stdout.write(`${color('green', '✓')} ${msg}\n`);
}

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
