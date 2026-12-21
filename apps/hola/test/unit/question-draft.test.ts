/**
 * @name question-draft.test.ts
 * @description 自动化测试：提问草稿持久化
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  clearQuestionDraft,
  readQuestionDraft,
  writeQuestionDraft,
} from '@/pages/sessions/lib/question-draft'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
}

describe('提问草稿持久化', () => {
  it('按提问 id 保存选中项、文本与跳过状态并可清除', () => {
    const storage = memoryStorage()
    expect(readQuestionDraft('q1', storage)).toEqual({ selected: {}, text: {}, skipped: {} })
    writeQuestionDraft(
      'q1',
      { selected: { q1: ['测试'] }, text: { q1: '备注' }, skipped: {} },
      storage,
    )
    expect(readQuestionDraft('q1', storage)).toEqual({
      selected: { q1: ['测试'] },
      text: { q1: '备注' },
      skipped: {},
    })
    clearQuestionDraft('q1', storage)
    expect(readQuestionDraft('q1', storage).selected).toEqual({})
  })

  it('存储损坏时降级为空草稿', () => {
    const storage = {
      getItem: () => '{bad json',
      setItem: () => undefined,
    }
    expect(readQuestionDraft('q1', storage)).toEqual({ selected: {}, text: {}, skipped: {} })
  })
})
