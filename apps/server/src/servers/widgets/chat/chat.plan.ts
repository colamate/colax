/**
 * @name chat.plan.ts
 * @description 计算 `/plan` 命令执行后的计划模式状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 计算 `/plan` 命令执行后的计划模式状态。
 *
 * @param args 命令参数：无参数翻转；on/进入 开启；off/exit/退出 关闭
 * @param current 当前计划模式
 */
export function nextPlanMode(args: string, current: boolean): boolean {
  const term = args.trim().toLowerCase()
  if (term === 'off' || term === 'exit' || term === '退出') return false
  if (term === 'on' || term === '进入') return true
  return !current
}
