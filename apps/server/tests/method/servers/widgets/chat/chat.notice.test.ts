/**
 * @name chat.notice.test.ts
 * @description 自动化测试：DSH 语义通知映射
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { noticeFromEvent, subagentNotice } from '@widget/chat/chat.service.js'

describe('DSH 语义通知映射', () => {
  it('命令事件映射为命令卡片', () => {
    expect(noticeFromEvent('command/run', { name: 'compact', args: '--all' })).toEqual({
      kind: 'command',
      status: 'running',
      title: '压缩上下文',
      detail: '--all',
    })
    expect(noticeFromEvent('command/done', { kind: 'error', text: '命令不可用' })).toEqual({
      kind: 'command',
      status: 'error',
      title: '命令执行失败',
      detail: '命令不可用',
    })
    expect(
      noticeFromEvent('command/done', {
        kind: 'success',
        text: 'Compacted 18 history items (~11590 tokens).',
      }),
    ).toEqual({
      kind: 'command',
      status: 'done',
      title: '命令执行完成',
      detail: '已压缩 18 条历史消息（约 11590 tokens）',
    })
  })

  it('上下文压缩过程不进入对话卡片，仅失败时返回错误卡片', () => {
    expect(noticeFromEvent('compaction/start', {})).toBeNull()
    expect(noticeFromEvent('compaction/end', {})).toBeNull()
    expect(noticeFromEvent('compaction/end', { error: {} })).toBeNull()
    expect(noticeFromEvent('compaction/end', { error: { message: '上下文过长' } })).toEqual({
      kind: 'compaction',
      status: 'error',
      title: '上下文压缩失败',
      detail: '上下文过长',
    })
  })

  it('顶层子代理通知只接受本会话并映射进行中/完成/失败', () => {
    const started = subagentNotice(
      'subagent.started',
      { parentSessionId: 'root', childSessionId: 'child-12345678' },
      'root',
    )
    expect(started).toMatchObject({ kind: 'subagent', status: 'running' })
    expect(started?.detail).toContain('child-12')

    const finished = subagentNotice(
      'subagent.finished',
      {
        parentSessionId: 'root',
        childSessionId: 'child',
        provider: 'local',
        status: 'error',
        stopReason: 'failed',
      },
      'root',
    )
    expect(finished).toMatchObject({
      kind: 'subagent',
      status: 'error',
      title: '子代理运行失败',
      detail: 'local · failed',
    })
    expect(
      subagentNotice(
        'subagent.finished',
        { parentSessionId: 'other', childSessionId: 'child' },
        'root',
      ),
    ).toBeNull()
  })
})
