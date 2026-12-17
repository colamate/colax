/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import {
  expandSkillPrompt,
  extractSkillInstructions,
} from '../../../../../src/servers/widgets/chat/chat.skills.js'

describe('技能指令解析', () => {
  it('兼容 instructions / prompt / content 并忽略空白值', () => {
    expect(extractSkillInstructions({ instructions: ' 步骤一 ' })).toBe('步骤一')
    expect(extractSkillInstructions({ prompt: '提示词' })).toBe('提示词')
    expect(extractSkillInstructions({ content: '正文' })).toBe('正文')
    expect(extractSkillInstructions({ instructions: '  ', prompt: '' })).toBe('')
    expect(extractSkillInstructions(null)).toBe('')
  })

  it('展开技能调用提示词包含技能名、指令与用户输入', () => {
    const prompt = expandSkillPrompt({ name: 'demo', instructions: '先检查再修改' }, '整理 README')
    expect(prompt).toContain('技能：demo')
    expect(prompt).toContain('先检查再修改')
    expect(prompt).toContain('用户输入：整理 README')
    expect(expandSkillPrompt({ name: 'demo', instructions: 'x' }, '')).toContain(
      '用户输入：请按技能说明执行。',
    )
  })
})
