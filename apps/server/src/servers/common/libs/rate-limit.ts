/**
 * @name rate-limit.ts
 * @description Test runs share one Redis instance, so a fixed key would let parallel workers
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError, tooManyRequests } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import { getRedis } from '@common/libs/redis.js'

interface MemoryCounter {
  count: number
  resetAt: number
}

const memoryCounters = new Map<string, MemoryCounter>()
let memorySweepAt = 0

/**
 * Test runs share one Redis instance, so a fixed key would let parallel workers
 * and back-to-back runs eat the same window (the manager login test started
 * returning 429). Namespace the counters per worker process instead; production
 * keys stay unchanged.
 */
const keyPrefix = env.NODE_ENV === 'test' ? `rl-test:${process.pid}:` : ''

function scopedKey(key: string): string {
  return keyPrefix === '' ? key : `${keyPrefix}${key}`
}

function enforceMemory(key: string, limit: number, windowSeconds: number): void {
  const now = Date.now()

  if (now > memorySweepAt) {
    for (const [entryKey, entry] of memoryCounters) {
      if (entry.resetAt <= now) {
        memoryCounters.delete(entryKey)
      }
    }
    memorySweepAt = now + 60_000
  }

  const existing = memoryCounters.get(key)
  const counter =
    existing && existing.resetAt > now
      ? existing
      : { count: 0, resetAt: now + windowSeconds * 1000 }
  counter.count += 1
  memoryCounters.set(key, counter)

  if (counter.count > limit) {
    throw tooManyRequests('Too many requests, please retry later')
  }
}

/**
 * Fixed-window rate limit. Uses Redis in production; falls back to an in-process
 * map when Redis is unavailable so local development and tests stay usable.
 */
export async function enforceRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const storageKey = scopedKey(key)
  try {
    const redis = getRedis()
    if (redis.status === 'wait') {
      await redis.connect()
    }

    const count = await redis.incr(storageKey)
    if (count === 1) {
      await redis.expire(storageKey, windowSeconds)
    }

    if (count > limit) {
      throw tooManyRequests('Too many requests, please retry later')
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }
    enforceMemory(storageKey, limit, windowSeconds)
  }
}
