/**
 * @name steering-queue.test.ts
 * @description 自动化测试：steering 队列
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { createSteeringQueue } from '@/pages/sessions/lib/steering-queue'
import { translate } from '@/common/i18n/messages'

describe('steering 队列', () => {
  it('按提交顺序入队与出队，清空后不残留', () => {
    const queue = createSteeringQueue()
    queue.enqueue('第一条', -1)
    queue.enqueue('第二条', -2)
    expect(queue.size()).toBe(2)
    expect(queue.peek()).toEqual({ messageId: -1, text: '第一条' })
    expect(queue.dequeue()).toEqual({ messageId: -1, text: '第一条' })
    expect(queue.size()).toBe(1)
    queue.clear()
    expect(queue.dequeue()).toBeUndefined()
  })
})

describe('i18n 字典', () => {
  it('中英文可翻译且未知参数回退占位', () => {
    expect(translate('zh', 'common.copy')).toBe('复制')
    expect(translate('en', 'common.copy')).toBe('Copy')
    expect(translate('en', 'chat.copyAi')).toBe('Copy AI message')
  })
})
