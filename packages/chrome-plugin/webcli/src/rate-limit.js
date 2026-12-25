import { rateLimitConfigFile, rateLimitStateFile, readJsonFile, writeJsonFile, ensureHome } from './config.js';

const DEFAULTS = {
  xiaohongshu: { minIntervalMs: 15000, dailyLimit: 30 },
};

export function getRateLimitConfig(site) {
  const fileCfg = readJsonFile(rateLimitConfigFile(), {});
  const base = DEFAULTS[site] ?? { minIntervalMs: 1000, dailyLimit: 200 };
  const override = fileCfg?.[site] ?? {};
  return { ...base, ...override };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function checkRateLimit(site) {
  const cfg = getRateLimitConfig(site);
  const state = readJsonFile(rateLimitStateFile(), {});
  const entry = state[site] ?? {};
  const now = Date.now();
  if (cfg.dailyLimit > 0) {
    const count = entry.date === today() ? entry.count || 0 : 0;
    if (count >= cfg.dailyLimit) {
      return { allowed: false, message: `${site} 今日调用次数已达上限（${cfg.dailyLimit} 次/天）。可在 ~/.webcli-pro/rate-limit-config.json 调整。` };
    }
  }
  if (cfg.minIntervalMs > 0 && entry.lastAt) {
    const wait = cfg.minIntervalMs - (now - entry.lastAt);
    if (wait > 0) {
      return { allowed: false, message: `${site} 速率限制：请 ${Math.ceil(wait / 1000)} 秒后重试（最小间隔 ${cfg.minIntervalMs / 1000}s）。`, retryAfterMs: wait };
    }
  }
  return { allowed: true };
}

export function recordRequest(site) {
  ensureHome();
  const state = readJsonFile(rateLimitStateFile(), {});
  const prev = state[site] ?? {};
  const count = prev.date === today() ? (prev.count || 0) + 1 : 1;
  state[site] = { date: today(), count, lastAt: Date.now() };
  writeJsonFile(rateLimitStateFile(), state);
}

export function resetRateLimit(site) {
  const state = readJsonFile(rateLimitStateFile(), {});
  if (site) delete state[site];
  else for (const k of Object.keys(state)) delete state[k];
  writeJsonFile(rateLimitStateFile(), state);
}
