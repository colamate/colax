/**
 * @name chat.goal.ts
 * @description 解析 `/goal` 命令参数：
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type GoalCommandAction = 'show' | 'set' | 'pause' | 'resume' | 'clear'

export interface ParsedGoalCommand {
  readonly action: GoalCommandAction
  readonly text: string
}

/**
 * 解析 `/goal` 命令参数：
 * 空参数查看；pause/暂停、resume/继续、clear/清除 为控制动作；其余文本设置为目标。
 */
export function parseGoalCommand(args: string): ParsedGoalCommand {
  const trimmed = args.trim()
  if (trimmed === '') return { action: 'show', text: '' }
  const term = trimmed.toLowerCase()
  if (term === 'pause' || term === '暂停') return { action: 'pause', text: '' }
  if (term === 'resume' || term === '继续') return { action: 'resume', text: '' }
  if (term === 'clear' || term === '清除') return { action: 'clear', text: '' }
  return { action: 'set', text: trimmed }
}

/**
 * 在普通提示词前注入当前活跃目标，让模型感知会话长期目标。
 *
 * @param prompt 用户提示词
 * @param goal 会话目标状态；暂停或未设置时不注入
 */
export function withGoalContext(
  prompt: string,
  goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null },
): string {
  if (goal.goalStatus !== 'active' || goal.goalText === null || goal.goalText.trim() === '') {
    return prompt
  }
  return `当前目标：${goal.goalText.trim()}\n\n${prompt}`
}
