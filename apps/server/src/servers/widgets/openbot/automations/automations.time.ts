/**
 * @name automations.time.ts
 * @description 计算下一次运行时间：从 from 起延后 intervalMinutes 分钟。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 计算下一次运行时间：从 from 起延后 intervalMinutes 分钟。 */
export function nextRunAt(from: Date, intervalMinutes: number): Date {
  const minutes = Number.isFinite(intervalMinutes) && intervalMinutes > 0 ? intervalMinutes : 1
  return new Date(from.getTime() + minutes * 60_000)
}
