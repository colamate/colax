/**
 * @name chat.timeout.activity.test.ts
 * @description 自动化测试：DSH 内部事件活动期间不得误触发空闲超时看门狗。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ensureRuntime } from '@widget/chat/chat.runtime.js'
import { streamChat } from '@widget/chat/chat.service.js'
import type {
  ChatFrame,
  NotificationHandler,
  RpcFrame,
  SessionLike,
} from '@widget/chat/chat.types.js'

const mocks = vi.hoisted(() => ({
  appendEvent: vi.fn(async () => undefined),
}))

vi.mock('@common/libs/env.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@common/libs/env.js')>()
  return { ...actual, env: { ...actual.env, OPENBOT_CHAT_TIMEOUT_SECONDS: 1 } }
})

vi.mock('@widget/chat/chat.runtime.js', () => ({
  ensureRuntime: vi.fn(),
  startChatRuntimeSweeper: vi.fn(() => () => undefined),
  stopChatRuntime: vi.fn(() => false),
  stopChatRuntimes: vi.fn(),
  stopChatSessions: vi.fn(),
}))

vi.mock('@widget/session/session.service.js', () => ({
  appendEvent: mocks.appendEvent,
  getSessionPlanMode: vi.fn(async () => false),
  saveSessionPlan: vi.fn(async () => undefined),
  setSessionPermissionPreset: vi.fn(async () => undefined),
  toggleSessionPlanMode: vi.fn(async () => false),
}))

vi.mock('@widget/session/session.goal.js', () => ({
  clearSessionGoal: vi.fn(async () => ({ goalText: null, goalStatus: null })),
  readSessionGoal: vi.fn(async () => ({ goalText: null, goalStatus: null })),
  setSessionGoal: vi.fn(async () => ({ goalText: '测试目标', goalStatus: 'active' })),
  setSessionGoalStatus: vi.fn(async () => ({ goalText: '测试目标', goalStatus: 'active' })),
}))

vi.mock('@widget/chat/chat-status.js', () => ({
  clearSessionError: vi.fn(),
  isSessionRunning: vi.fn(() => false),
  markSessionError: vi.fn(),
  markSessionRunning: vi.fn(),
}))

vi.mock('@widget/chat/chat.skills.js', () => ({
  expandSkillPrompt: vi.fn(
    (skill: { instructions: string }, args: string) => `${skill.instructions}\n${args}`,
  ),
  resolveSkillCommand: vi.fn(async () => null),
}))

vi.mock('@widget/chat/title.service.js', () => ({
  suggestSessionTitle: vi.fn(async () => undefined),
}))

/** 最小的 SDK 运行时替身：记录请求、捕获通知处理器并暴露关闭状态。 */
class FakeRuntime {
  model = 'test-model'
  busy = false
  lastUsed = 0
  stopped = false
  close = vi.fn()
  notificationHandler: NotificationHandler | undefined
  request = vi.fn(async (_method: string, _params: Record<string, unknown>) => ({ ok: true }))
  setServerRequestHandler = vi.fn()
  onAssistantStream = vi.fn(() => () => undefined)
  onNotification = vi.fn((handler: NotificationHandler) => {
    this.notificationHandler = handler
    return () => {
      if (this.notificationHandler === handler) this.notificationHandler = undefined
    }
  })
  onExit = vi.fn(() => () => undefined)
}

const session: SessionLike = {
  id: 'timeout-compaction-session',
  workspaceDir: null,
  providerKind: null,
  model: null,
  reasoningEffort: null,
  contextWindow: null,
  maxOutput: null,
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('空闲超时看门狗与 DSH 内部事件', () => {
  it('上下文压缩持续超过超时阈值时，不产生 CHAT_TIMEOUT 且正常完成', async () => {
    const runtime = new FakeRuntime()
    vi.mocked(ensureRuntime).mockResolvedValue(runtime as never)
    const frames: ChatFrame[] = []
    const done = streamChat('owner-timeout', session, '继续任务', (frame) => frames.push(frame))

    await vi.waitFor(() =>
      expect(runtime.request).toHaveBeenCalledWith('session/prompt', expect.anything()),
    )
    // 等 prompt 被受理并创建看门狗后再注入事件，模拟真实的长压缩过程。
    await pause(100)
    const emitEvent = (type: string, data: Record<string, unknown> = {}): void => {
      const frame: RpcFrame = {
        method: 'session.event',
        params: { sessionId: session.id, event: { type, data } },
      }
      runtime.notificationHandler?.(frame)
    }

    // 每 400ms 一次内部事件，间隔小于 1s 超时阈值，但总时长超过阈值；
    // 这些 compaction 事件不会发前端帧，旧实现会在此过程中误判空闲。
    emitEvent('compaction/start', { turn: 8, compactionId: 'c1' })
    await pause(400)
    emitEvent('compaction/summary', { model: runtime.model, usage: { outputTokens: 12093 } })
    await pause(400)
    emitEvent('compaction/start', { turn: 8, compactionId: 'c2' })
    await pause(400)
    emitEvent('compaction/end', { turn: 8, compactionId: 'c2' })
    await pause(200)
    emitEvent('turn/end', { turn: 8, reason: { kind: 'completed' } })

    await done

    expect(frames.some((frame) => frame.type === 'done')).toBe(true)
    expect(frames.some((frame) => frame.type === 'error' && frame.code === 'CHAT_TIMEOUT')).toBe(
      false,
    )
    expect(runtime.close).not.toHaveBeenCalled()
  })
})
