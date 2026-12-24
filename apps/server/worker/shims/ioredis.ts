/**
 * @name ioredis.ts
 * @description Workers 无 Redis 连接：提供最小 stub 让限流回退到进程内计数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 最小 ioredis 兼容 stub：仅实现调用方用到的状态与命令。 */
export class Redis {
  status = 'wait'

  constructor(..._args: unknown[]) {}

  on(_event: string, _listener: (...args: unknown[]) => void): this {
    return this
  }

  async connect(): Promise<void> {
    this.status = 'ready'
  }

  async ping(): Promise<string> {
    return 'PONG'
  }

  async incr(): Promise<number> {
    throw new Error('Redis is unavailable in the edge runtime')
  }

  async expire(): Promise<number> {
    return 1
  }

  async quit(): Promise<'OK'> {
    return 'OK'
  }

  disconnect(): void {
    this.status = 'end'
  }
}

export default Redis
