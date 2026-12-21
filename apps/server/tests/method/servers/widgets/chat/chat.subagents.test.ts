/**
 * @name chat.subagents.test.ts
 * @description 自动化测试：子代理活动聚合
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { summarizeSubagents } from '../../../../../src/servers/widgets/chat/chat.subagents.js'

describe('子代理活动聚合', () => {
  it('按子会话 id 合并 started/finished，保留失败状态与最新时间', () => {
    const rows = [
      {
        id: 1,
        payload: { kind: 'subagent', status: 'running', title: '子代理运行中', subagentId: 'c1' },
        createdAt: new Date('2026-12-18T00:00:00.000Z'),
      },
      {
        id: 2,
        payload: {
          kind: 'subagent',
          status: 'error',
          title: '子代理运行失败',
          detail: 'local · failed',
          subagentId: 'c1',
        },
        createdAt: new Date('2026-12-18T00:00:05.000Z'),
      },
      {
        id: 3,
        payload: { kind: 'approval', status: 'done', title: '审批已处理' },
        createdAt: new Date('2026-12-18T00:00:06.000Z'),
      },
      {
        id: 4,
        payload: { kind: 'subagent', status: 'done', title: '子代理已结束' },
        createdAt: new Date('2026-12-18T00:00:07.000Z'),
      },
    ]
    const result = summarizeSubagents(rows)
    expect(result).toHaveLength(2)
    expect(result.find((item) => item.id === 'c1')).toEqual({
      id: 'c1',
      title: '子代理运行失败',
      status: 'error',
      detail: 'local · failed',
      updatedAt: '2026-12-18T00:00:05.000Z',
    })
    expect(result.find((item) => item.id === 'notice-4')?.status).toBe('done')
  })
})
