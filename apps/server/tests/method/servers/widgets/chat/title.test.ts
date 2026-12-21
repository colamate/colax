/**
 * @name title.test.ts
 * @description 自动化测试：会话标题生成
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  buildTitlePrompt,
  cleanGeneratedTitle,
} from '../../../../../src/servers/widgets/chat/title.service.js'

describe('会话标题生成', () => {
  it('取首个非空行并去掉引号/标点', () => {
    expect(cleanGeneratedTitle('“北京天气预报”。\n第二行')).toBe('北京天气预报')
    expect(cleanGeneratedTitle('**项目结构梳理**')).toBe('项目结构梳理')
  })

  it('空输出返回空串', () => {
    expect(cleanGeneratedTitle('   \n  ')).toBe('')
    expect(cleanGeneratedTitle('""')).toBe('')
  })

  it('超长标题截断到 20 字并加省略号', () => {
    const title = cleanGeneratedTitle('一'.repeat(30))
    expect(Array.from(title)).toHaveLength(20)
    expect(title.endsWith('…')).toBe(true)
  })

  it('提示词包含用户首条消息', () => {
    expect(buildTitlePrompt('帮我看看这个报错')).toContain('帮我看看这个报错')
    expect(buildTitlePrompt('帮我看看这个报错')).toContain('只输出标题本身')
  })
})
