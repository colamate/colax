/**
 * @name redis.ts
 * @description Lazily created Redis client shared by the process.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Redis } from 'ioredis'

import { env } from '@common/libs/env.js'

let client: Redis | null = null
let warned = false

/** Lazily created Redis client shared by the process. */
export function getRedis(): Redis {
  if (!client) {
    client = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 2_000)),
    })

    client.on('error', (error) => {
      if (warned) {
        return
      }
      warned = true
      console.warn(`[redis] unavailable, falling back where possible: ${error.message}`)
    })
  }

  return client
}

async function ensureConnected(redis: Redis): Promise<void> {
  if (redis.status === 'wait') {
    await redis.connect()
  }
}

export async function pingRedis(): Promise<boolean> {
  try {
    const redis = getRedis()
    await ensureConnected(redis)
    return (await redis.ping()) === 'PONG'
  } catch {
    return false
  }
}

export async function closeRedis(): Promise<void> {
  if (!client) {
    return
  }

  const current = client
  client = null
  await current.quit().catch(() => undefined)
}
