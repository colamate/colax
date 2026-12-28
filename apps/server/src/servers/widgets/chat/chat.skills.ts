/**
 * @name chat.skills.ts
 * @description 已解析的技能调用：技能名与稳定保存的指令正文。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, eq } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { skills } from '@common/database/schema.js'
import { skillInstructionsOf } from '@widget/openbot/assets/skill.manifest.js'

/** 已解析的技能调用：技能名与稳定保存的指令正文。 */
export interface SkillInvocation {
  readonly name: string
  readonly instructions: string
}

/**
 * 从技能配置中提取指令正文，兼容 instructions / prompt / content 三种键。
 *
 * @param config 技能 config JSON
 * @returns 非空指令正文；缺失时返回空字符串
 */
export function extractSkillInstructions(config: unknown): string {
  if (typeof config !== 'object' || config === null) return ''
  const record = config as Record<string, unknown>
  for (const key of ['instructions', 'prompt', 'content']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim()
    }
  }
  return ''
}

/**
 * 查找当前用户启用的同名技能（大小写不敏感）。
 *
 * @param ownerId 会话归属用户
 * @param name 斜杠命令名（不含前导 `/`）
 * @returns 命中技能；未找到返回 null
 */
export async function resolveSkillCommand(
  ownerId: string,
  name: string,
): Promise<SkillInvocation | null> {
  const term = name.trim().toLowerCase()
  if (term === '') return null
  const rows = await db
    .select()
    .from(skills)
    .where(and(eq(skills.ownerId, ownerId), eq(skills.enabled, true)))
  const row = rows.find((item) => item.name.toLowerCase() === term)
  if (row === undefined) return null
  const instructions =
    skillInstructionsOf({ manifest: row.manifest, config: row.config }) ||
    extractSkillInstructions(row.config) ||
    `使用技能「${row.name}」协助完成用户请求。`
  return { name: row.name, instructions }
}

/**
 * 把技能调用展开为发送给模型的提示词。
 *
 * @param skill 已解析技能
 * @param args 用户在命令后附带的参数
 * @returns 包含技能指令与用户输入的完整提示词
 */
export function expandSkillPrompt(skill: SkillInvocation, args: string): string {
  const request = args.trim() === '' ? '请按技能说明执行。' : args.trim()
  return `[技能：${skill.name}]\n${skill.instructions}\n\n用户输入：${request}`
}
