/**
 * @name new-session-model.test.ts
 * @description 自动化测试：新会话草稿模型选择转换与落库字段
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { EMPTY_MODEL_SELECTION, type ModelSelection } from '@pages/sessions/interface/types'
import { hasModelSelection, newSessionModelDraft } from '@pages/sessions/lib/model-menu'

function readSource(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), 'utf8')
}

const selected: ModelSelection = {
  providerKind: 'custom',
  model: 'mock-chat-2',
  reasoningEffort: 'high',
  contextWindow: 128_000,
  maxOutput: 16_384,
}

describe('新会话草稿模型选择', () => {
  it('未覆盖时省略全部模型字段，创建会话跟随默认', () => {
    expect(hasModelSelection(EMPTY_MODEL_SELECTION)).toBe(false)
    expect(newSessionModelDraft(EMPTY_MODEL_SELECTION)).toEqual({})
  })

  it('选择具体模型时完整提交供应商、模型与会话参数', () => {
    expect(hasModelSelection(selected)).toBe(true)
    expect(newSessionModelDraft(selected)).toEqual({
      providerKind: 'custom',
      model: 'mock-chat-2',
      reasoningEffort: 'high',
      contextWindow: 128_000,
      maxOutput: 16_384,
    })
  })

  it('仅部分覆盖时只提交非空字段，不把 null 写进创建请求', () => {
    expect(
      newSessionModelDraft({
        providerKind: 'deepseek',
        model: 'deepseek-chat',
        reasoningEffort: null,
        contextWindow: null,
        maxOutput: null,
      }),
    ).toEqual({ providerKind: 'deepseek', model: 'deepseek-chat' })
  })

  it('新建会话流程接入草稿模型：选择器可改状态且创建时随请求落库', () => {
    const data = readSource('../../src/pages/sessions/module/data/useSessionData.ts')
    const stream = readSource('../../src/pages/sessions/module/chat/useChatStream.ts')
    expect(data).toContain('draftModel')
    expect(data).toContain('setDraftModel({ ...next })')
    expect(data).toContain('setDraftModel(EMPTY_MODEL_SELECTION)')
    expect(stream).toContain('newSessionModelDraft(draftModelRef.current)')
  })
})
