/**
 * @name chat.timeout.ts
 * @description 聊天回合的空闲超时看门狗：只在长时间没有任何模型/工具活动时触发。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 空闲超时看门狗：调用方在每次活动时 touch，超时后 promise 以错误 reject。 */
export interface IdleWatchdog {
  /** 超时后 reject 的 Promise；调用方与回合完成 Promise 做 race。 */
  readonly promise: Promise<never>
  /** 记录一次模型/工具活动，重置空闲计时。 */
  touch(): void
  /** 停止计时并释放定时器。 */
  dispose(): void
}

/**
 * 创建空闲超时看门狗。
 *
 * 与“整轮总时长超时”不同，只要模型仍在输出、工具仍在返回结果，
 * 计时就会被 touch 重置；只有连续 timeoutMs 毫秒没有任何活动才触发。
 *
 * @param timeoutMs 允许的最大空闲毫秒数
 * @param onTimeout 超时触发时的回调（用于停止底层运行时）
 * @returns 看门狗句柄
 */
export function createIdleWatchdog(timeoutMs: number, onTimeout: () => void): IdleWatchdog {
  let lastActivityAt = Date.now()
  let timer: NodeJS.Timeout | undefined
  let rejectPromise: ((error: Error) => void) | undefined
  const promise = new Promise<never>((_, reject) => {
    rejectPromise = reject
  })
  const checkEvery = Math.max(10, Math.min(5000, Math.floor(timeoutMs / 4)))
  timer = setInterval(() => {
    if (Date.now() - lastActivityAt < timeoutMs) return
    if (timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
    onTimeout()
    rejectPromise?.(new Error('本轮空闲超时'))
  }, checkEvery)
  timer.unref?.()
  return {
    promise,
    touch() {
      lastActivityAt = Date.now()
    },
    dispose() {
      if (timer !== undefined) {
        clearInterval(timer)
        timer = undefined
      }
    },
  }
}
