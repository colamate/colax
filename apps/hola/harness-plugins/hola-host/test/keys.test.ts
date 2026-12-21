/**
 * @name keys.test.ts
 * @description 自动化测试：inspectCredential
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { CREDENTIAL_RULES, inspectCredential } from '../src/keys.js'

const deepseek = CREDENTIAL_RULES.find((rule) => rule.ref === 'DEEPSEEK_API_KEY')
const openai = CREDENTIAL_RULES.find((rule) => rule.ref === 'OPENAI_API_KEY')
const anthropic = CREDENTIAL_RULES.find((rule) => rule.ref === 'ANTHROPIC_API_KEY')

if (deepseek === undefined || openai === undefined || anthropic === undefined) {
  throw new Error('credential rules are missing a shipped provider')
}

describe('inspectCredential', () => {
  it('accepts a matching DeepSeek key', () => {
    expect(inspectCredential(deepseek, 'sk-0123456789abcdef0123456789abcdef')).toBeUndefined()
  })

  it('flags an OpenRouter key pasted into the DeepSeek slot', () => {
    const warning = inspectCredential(
      deepseek,
      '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',
    )
    expect(warning?.ref).toBe('DEEPSEEK_API_KEY')
    expect(warning?.looksLike).toBe('OpenRouter')
    expect(warning?.prefix).toBe('sk-or-v1-…')
    expect(warning?.message).toContain('https://openrouter.ai/api/v1')
    expect(warning?.message).toContain('401')
    // The diagnostic must never echo the secret itself.
    expect(warning?.message).not.toContain('5970c861')
    expect(warning?.prefix).not.toContain('5970c861')
  })

  it('flags an Anthropic key pasted into the OpenAI slot', () => {
    const warning = inspectCredential(openai, 'sk-ant-api03-abcdefghijklmnop')
    expect(warning?.looksLike).toBe('Anthropic')
  })

  it('accepts an Anthropic key in its own slot', () => {
    expect(inspectCredential(anthropic, 'sk-ant-api03-abcdefghijklmnop')).toBeUndefined()
  })

  it('flags a key with an unrecognised prefix', () => {
    const warning = inspectCredential(deepseek, 'Bearer-something-else')
    expect(warning?.looksLike).toBeUndefined()
    expect(warning?.message).toContain('401')
  })

  it('ignores an unset credential', () => {
    expect(inspectCredential(deepseek, '')).toBeUndefined()
    expect(inspectCredential(deepseek, '   ')).toBeUndefined()
  })
})
