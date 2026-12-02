import { AppError, tooManyRequests } from './app-error.js'
import { getRedis } from './redis.js'

interface MemoryCounter {
  count: number
  resetAt: number
}

const memoryCounters = new Map<string, MemoryCounter>()
let memorySweepAt = 0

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
  const counter = existing && existing.resetAt > now ? existing : { count: 0, resetAt: now + windowSeconds * 1000 }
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
  try {
    const redis = getRedis()
    if (redis.status === 'wait') {
      await redis.connect()
    }

    const count = await redis.incr(key)
    if (count === 1) {
      await redis.expire(key, windowSeconds)
    }

    if (count > limit) {
      throw tooManyRequests('Too many requests, please retry later')
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }
    enforceMemory(key, limit, windowSeconds)
  }
}
