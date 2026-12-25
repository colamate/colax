/**
 * @name chat-turns.test.ts
 * @description 自动化测试：buildConversation
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { ChatMessage } from '@widget/api/interface/sessions'
import {
  buildConversation,
  categorizeTool,
  isContinuableError,
  lastReplyId,
  reasoningPreview,
  toolDurationMs,
  toolSummary,
  turnOutcome,
  turnText,
} from '@widget/lib/chat-turns'

function message(
  id: number,
  role: ChatMessage['role'],
  text: string,
  tool?: ChatMessage['tool'],
): ChatMessage {
  return {
    id,
    role,
    text,
    createdAt: `2026-12-04T10:00:${String(id).padStart(2, '0')}.000Z`,
    ...(tool === undefined ? {} : { tool }),
  }
}

function toolMessage(
  id: number,
  name: string,
  args: string,
  extra: Partial<NonNullable<ChatMessage['tool']>> = {},
): ChatMessage {
  return message(id, 'tool', name, {
    callId: `c${id}`,
    name,
    arguments: args,
    status: 'done',
    ...extra,
  })
}

describe('buildConversation', () => {
  it('保留模型真实顺序：过程组之后是阶段回复', () => {
    const items = buildConversation(
      [
        message(1, 'user', '看看目录'),
        message(2, 'reasoning', '先列目录'),
        toolMessage(3, 'bash', '{"command":"ls"}', { output: 'a.txt' }),
        message(4, 'assistant', '目录里有 **a.txt**'),
      ],
      false,
    )

    expect(items).toHaveLength(1)
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.parts.map((part) => part.kind)).toEqual(['group', 'reply'])
    const group = turn.turn.parts[0]
    if (group?.kind !== 'group') throw new Error('首项应为过程组')
    expect(group.group.rows.map((row) => row.message.tool?.name ?? row.message.text)).toEqual([
      '先列目录',
      'bash',
    ])
    expect(group.group.title).toBe('执行了命令')
    expect(turn.turn.toolCount).toBe(1)
    expect(turn.turn.stepCount).toBe(2)
  })

  it('回复会截断过程组，形成多个阶段', () => {
    const items = buildConversation(
      [
        message(1, 'user', '做两步'),
        toolMessage(2, 'read', '{"file_path":"a.ts"}'),
        message(3, 'assistant', '第一步完成'),
        message(4, 'reasoning', '继续'),
        toolMessage(5, 'edit', '{"file_path":"a.ts"}'),
        message(6, 'assistant', '全部完成'),
      ],
      false,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.parts.map((part) => part.kind)).toEqual([
      'group',
      'reply',
      'group',
      'reply',
    ])
    expect(turnText(turn.turn)).toBe('第一步完成\n\n全部完成')
  })

  it('过滤历史里的压缩上下文成功卡片，只保留失败提示', () => {
    const compaction = (id: number, status: 'running' | 'done' | 'error') => ({
      ...message(id, 'notice', '压缩'),
      notice: {
        kind: 'compaction',
        status,
        title: status === 'error' ? '上下文压缩失败' : '正在压缩上下文',
      },
    })
    const items = buildConversation(
      [
        message(1, 'user', '今天天气'),
        compaction(2, 'running'),
        compaction(3, 'done'),
        compaction(4, 'running'),
        compaction(5, 'done'),
        compaction(6, 'error'),
        message(7, 'assistant', '回复'),
      ],
      false,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    const notices = turn.turn.parts.filter((part) => part.kind === 'notice')
    expect(notices).toHaveLength(1)
    expect(notices[0]?.kind === 'notice' && notices[0].message.notice?.status).toBe('error')
  })

  it('停止标记挂到当前轮次而不是独立气泡', () => {
    const items = buildConversation(
      [message(1, 'user', '停下'), message(2, 'assistant', '好'), message(3, 'stopped', '已停止生成')],
      false,
    )

    expect(items).toHaveLength(1)
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('停止标记应挂到当前轮次')
    expect(turn.turn.stopped?.text).toBe('已停止生成')
  })

  it('流式期间最后一轮保持未完成', () => {
    const items = buildConversation(
      [message(1, 'user', '你好'), message(2, 'assistant', '正在回复')],
      true,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.completed).toBe(false)
    expect(turn.turn.durationMs).toBeNull()
  })

  it('只有思考没有正文的轮次标记为 empty，不会伪装成已完成结果', () => {
    const items = buildConversation(
      [message(1, 'user', '北京天气'), message(2, 'reasoning', '先查一下数据')],
      false,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.parts).toHaveLength(1)
    expect(turnOutcome(turn.turn)).toBe('empty')
  })

  it('chat/error 挂到当前轮次，历史刷新后仍可解释失败原因', () => {
    const items = buildConversation(
      [
        message(1, 'user', '为什么没有完成'),
        message(2, 'reasoning', '模型还在思考'),
        message(3, 'error', '模型响应超时，请稍后重试'),
      ],
      false,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.error?.text).toBe('模型响应超时，请稍后重试')
    expect(turnOutcome(turn.turn)).toBe('error')
  })

  it('服务端仍在运行时最后一轮保持进行中，即使本地没有 SSE', () => {
    const items = buildConversation(
      [message(1, 'user', '继续'), message(2, 'reasoning', '处理中')],
      true,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.completed).toBe(false)
    expect(turnOutcome(turn.turn)).toBe('running')
  })

  it('多轮按用户消息切分，最后一条回复 id 可取到', () => {
    const items = buildConversation(
      [
        message(1, 'user', '一'),
        message(2, 'assistant', '回复一'),
        message(3, 'user', '二'),
        message(4, 'assistant', '回复二'),
      ],
      false,
    )
    expect(items).toHaveLength(2)
    expect(lastReplyId(items)).toBe(4)
  })

  it('只有思考没有正文的轮次判定为空结果，而不是“已完成”', () => {
    const items = buildConversation(
      [message(1, 'user', '北京天气'), message(2, 'reasoning', '先查天气接口')],
      false,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.error).toBeNull()
    expect(turnOutcome(turn.turn)).toBe('empty')
  })

  it('失败事件挂到当前轮次，刷新后仍可解释原因', () => {
    const items = buildConversation(
      [
        message(1, 'user', '北京天气'),
        message(2, 'reasoning', '先查天气接口'),
        message(3, 'error', '模型响应超时，请稍后重试'),
      ],
      false,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turn.turn.error?.text).toBe('模型响应超时，请稍后重试')
    expect(turnOutcome(turn.turn)).toBe('error')
  })

  it('后端仍在运行时最后一轮保持进行中，不会误标已完成', () => {
    const items = buildConversation(
      [message(1, 'user', '北京天气'), message(2, 'reasoning', '先查天气接口')],
      true,
    )
    const turn = items[0]
    if (turn?.kind !== 'turn') throw new Error('应为轮次')
    expect(turnOutcome(turn.turn)).toBe('running')
    expect(turn.turn.completed).toBe(false)
  })
})

describe('工具分类与摘要', () => {
  it('按工具名归类', () => {
    expect(categorizeTool('web_search').key).toBe('webSearch')
    expect(categorizeTool('bash').key).toBe('commands')
    expect(categorizeTool('apply_patch').key).toBe('edit')
    expect(categorizeTool('unknown-tool').key).toBe('tools')
  })

  it('摘要优先描述、命令、路径与 URL', () => {
    expect(toolSummary({ callId: 'c', name: 'bash', arguments: '{"command":"pwd","description":"Print"}', status: 'done' })).toBe(
      'Print',
    )
    expect(toolSummary({ callId: 'c', name: 'read', arguments: '{"file_path":"/a/b.ts"}', status: 'done' })).toBe(
      '/a/b.ts',
    )
    expect(toolSummary({ callId: 'c', name: 'web_fetch', arguments: '{"url":"https://a"}', status: 'done' })).toBe(
      'https://a',
    )
  })

  it('耗时取结果时间与调用时间之差', () => {
    const call = message(1, 'tool', 'bash', {
      callId: 'c1',
      name: 'bash',
      arguments: '{}',
      status: 'done',
      finishedAt: '2026-12-04T10:00:03.500Z',
    })
    expect(toolDurationMs(call)).toBe(2_500)
    expect(
      toolDurationMs(
        message(2, 'tool', 'bash', { callId: 'c2', name: 'bash', arguments: '{}', status: 'running' }),
      ),
    ).toBeNull()
  })

  it('推理预览取首个非空行', () => {
    expect(reasoningPreview(message(1, 'reasoning', '\n 第一行 \n第二行'))).toBe('第一行')
    expect(reasoningPreview(message(2, 'reasoning', '   '))).toBe('')
  })
})

describe('isContinuableError', () => {
  const base: ChatMessage = {
    id: 1,
    role: 'error',
    text: '本轮运行失败',
    createdAt: '2026-12-25T00:00:00.000Z',
  }

  it('CHAT_TIMEOUT 错误提供「继续」操作', () => {
    expect(isContinuableError({ ...base, code: 'CHAT_TIMEOUT' })).toBe(true)
  })

  it('历史数据中仅带超时文案的失败也能继续', () => {
    expect(isContinuableError({ ...base, text: '模型响应超时，请稍后重试' })).toBe(true)
    expect(isContinuableError(null, '模型长时间无响应')).toBe(true)
  })

  it('认证/配置类失败不提供「继续」操作', () => {
    expect(isContinuableError({ ...base, code: 'CHAT_AUTH_FAILED', text: '模型密钥无效' })).toBe(
      false,
    )
    expect(isContinuableError(null, null)).toBe(false)
  })
})
