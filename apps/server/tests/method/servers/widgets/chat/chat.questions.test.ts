/**
 * @name chat.questions.test.ts
 * @description 自动化测试：parseQuestionRequest
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  answerQuestion,
  cancelSessionQuestions,
  holdQuestion,
  listPendingQuestions,
  onQuestionEvent,
  parseQuestionRequest,
  requestQuestion,
} from '../../../../../src/servers/widgets/chat/chat.questions.js'

describe('parseQuestionRequest', () => {
  it('解析单问题与选项对象', () => {
    const parsed = parseQuestionRequest({
      requestId: 'req-1',
      question: '选择部署环境',
      header: '部署',
      options: [{ label: '测试', value: 'test', description: '测试环境' }, '生产'],
      multiSelect: true,
      timeoutMs: 5000,
    })
    expect(parsed.requestId).toBe('req-1')
    expect(parsed.timeoutMs).toBe(5000)
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0]?.header).toBe('部署')
    expect(parsed.items[0]?.multiSelect).toBe(true)
    expect(parsed.items[0]?.options.map((item) => item.label)).toEqual(['测试', '生产'])
  })

  it('解析批量问题数组并兜底空问题', () => {
    const batch = parseQuestionRequest({
      questions: [
        { id: 'q1', question: '需要数据库吗？', options: ['是', '否'] },
        { id: 'q2', prompt: '补充说明' },
      ],
    })
    expect(batch.items.map((item) => item.id)).toEqual(['q1', 'q2'])
    expect(batch.items[0]?.options.map((item) => item.value)).toEqual(['是', '否'])
    const empty = parseQuestionRequest({})
    expect(empty.items).toHaveLength(1)
    expect(empty.items[0]?.question).toBe('请补充说明')
  })
})

describe('提问生命周期', () => {
  it('批量提交回答后结算并广播事件', async () => {
    const sessionId = 's-question-1'
    const events: string[] = []
    const off = onQuestionEvent(sessionId, (event) => events.push(event.type))
    const parsed = parseQuestionRequest({
      question: '选择环境',
      options: ['测试', '生产'],
    })
    const pending = requestQuestion(sessionId, parsed)
    const list = listPendingQuestions(sessionId)
    expect(list).toHaveLength(1)
    const answers = [{ questionId: parsed.items[0]!.id, selected: ['测试'], text: '备注' }]
    const result = answerQuestion(sessionId, list[0]!.id, answers)
    expect(result).toEqual({ expired: false, answers })
    await expect(pending).resolves.toEqual({ cancelled: false, answers })
    expect(listPendingQuestions(sessionId)).toHaveLength(0)
    expect(events).toEqual(['question-requested', 'question-resolved'])
    off()
  })

  it('超时放行 Host 但卡片保留，仍可补答', async () => {
    const sessionId = 's-question-expired'
    const parsed = parseQuestionRequest({
      question: '继续吗？',
      options: ['继续'],
      timeoutMs: 1000,
    })
    const pending = requestQuestion(sessionId, { ...parsed, timeoutMs: 20 })
    await expect(pending).resolves.toEqual({ cancelled: true, timedOut: true })
    const list = listPendingQuestions(sessionId)
    expect(list).toHaveLength(1)
    expect(list[0]?.expired).toBe(true)
    const result = answerQuestion(sessionId, list[0]!.id, [
      { questionId: 'q1', selected: ['继续'] },
    ])
    expect(result?.expired).toBe(true)
    expect(listPendingQuestions(sessionId)).toHaveLength(0)
  })

  it('延时更新截止时间并广播 question-updated', async () => {
    const sessionId = 's-question-hold'
    const events: string[] = []
    const off = onQuestionEvent(sessionId, (event) => events.push(event.type))
    const parsed = parseQuestionRequest({ question: '需要多久？' })
    const pending = requestQuestion(sessionId, { ...parsed, timeoutMs: 50 })
    const before = listPendingQuestions(sessionId)[0]!
    const updated = holdQuestion(sessionId, before.id)
    expect(updated).not.toBeNull()
    expect(updated!.timeoutAt).toBeGreaterThan(before.timeoutAt)
    expect(events).toContain('question-updated')
    cancelSessionQuestions(sessionId)
    await expect(pending).resolves.toEqual({ cancelled: true })
    expect(listPendingQuestions(sessionId)).toHaveLength(0)
    off()
  })
})
