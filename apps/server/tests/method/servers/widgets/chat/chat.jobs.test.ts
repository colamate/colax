/**
 * @name chat.jobs.test.ts
 * @description 自动化测试：后台任务聚合
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { summarizeJobs } from '../../../../../src/servers/widgets/chat/chat.jobs.js'

describe('后台任务聚合', () => {
  it('只识别 job/background 工具并计算耗时与输出', () => {
    const rows = [
      {
        type: 'chat/tool-call',
        payload: { callId: 'j1', name: 'job_start', arguments: '{"label":"构建前端"}' },
        createdAt: new Date('2026-12-18T00:00:00.000Z'),
      },
      {
        type: 'chat/tool-call',
        payload: { callId: 'w1', name: 'write_file', arguments: '{"path":"a.ts"}' },
        createdAt: new Date('2026-12-18T00:00:00.500Z'),
      },
      {
        type: 'chat/tool-result',
        payload: { callId: 'j1', output: 'build log', isError: false },
        createdAt: new Date('2026-12-18T00:00:01.500Z'),
      },
    ]
    expect(summarizeJobs(rows)).toEqual([
      {
        id: 'j1',
        name: 'job_start',
        label: '构建前端',
        status: 'done',
        startedAt: '2026-12-18T00:00:00.000Z',
        finishedAt: '2026-12-18T00:00:01.500Z',
        durationMs: 1500,
        output: 'build log',
      },
    ])
  })

  it('未完成 job 保持 running，错误结果标为 error', () => {
    const rows = [
      {
        type: 'chat/tool-call',
        payload: { callId: 'j1', name: 'background_run', arguments: '{}' },
        createdAt: new Date('2026-12-18T00:00:00.000Z'),
      },
      {
        type: 'chat/tool-call',
        payload: { callId: 'j2', name: 'job_start', arguments: '{"command":"ls"}' },
        createdAt: new Date('2026-12-18T00:00:01.000Z'),
      },
      {
        type: 'chat/tool-result',
        payload: { callId: 'j2', isError: true },
        createdAt: new Date('2026-12-18T00:00:02.000Z'),
      },
    ]
    const jobs = summarizeJobs(rows)
    expect(jobs.find((item) => item.id === 'j1')?.status).toBe('running')
    expect(jobs.find((item) => item.id === 'j2')?.status).toBe('error')
  })
})
