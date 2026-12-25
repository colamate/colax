import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { HOME_DIR } from './config.js';

const ADAPTERS_DIR = fileURLToPath(new URL('../adapters', import.meta.url));

function listJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const f of fs.readdirSync(full)) {
        if (f.endsWith('.js') && !f.startsWith('_') && !f.startsWith('.')) out.push(path.join(full, f));
      }
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out.sort();
}

let loaded = false;
export const loadErrors = [];

/** 加载内置适配器（adapters/<site>/*.js）与用户适配器（~/.webcli-pro/clis/*.js） */
export async function loadAdapters({ force = false } = {}) {
  if (loaded && !force) return;
  loaded = true;
  loadErrors.length = 0;

  const files = [
    ...listJsFiles(ADAPTERS_DIR),
    ...listJsFiles(path.join(HOME_DIR, 'clis')),
  ];
  const noCache = force || process.env.WPRO_NO_CACHE === '1';

  for (const file of files) {
    try {
      const url = pathToFileURL(file).href + (noCache ? `?t=${Date.now()}` : '');
      await import(url);
    } catch (err) {
      loadErrors.push({ file, error: err instanceof Error ? err.message : String(err) });
      if (process.env.WPRO_DEBUG === '1') {
        process.stderr.write(`[wpro] 加载适配器失败 ${file}: ${err?.stack || err}\n`);
      }
    }
  }
}

export function adaptersDir() {
  return ADAPTERS_DIR;
}
