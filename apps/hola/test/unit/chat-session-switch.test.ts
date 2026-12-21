/**
 * @name chat-session-switch.test.ts
 * @description 自动化测试：多会话运行状态
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * 多会话并发回归：一个会话运行时，输入框仍可编辑但不可发送；
 * 切换到其他会话必须中止上一会话的本地 SSE，避免 streaming 状态串会话。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const SESSIONS = join(HERE, '../../src/pages/sessions')

const composer = readFileSync(join(SESSIONS, 'components/Composer.tsx'), 'utf8')
const stream = readFileSync(join(SESSIONS, 'module/chat/useChatStream.ts'), 'utf8')
const page = readFileSync(join(SESSIONS, 'sessions.tsx'), 'utf8')

describe('多会话运行状态', () => {
  it('运行中输入框保持可编辑，发送由 running/streaming 共同门禁', () => {
    // textarea 不再被 streaming 禁用；用户可以在等待回复时继续输入。
    expect(composer).not.toMatch(/<Textarea[\s\S]*?disabled=\{props\.streaming\}/)
    expect(composer).toContain('props.streaming || props.running')
    expect(composer).toContain('canSendMessage(')
  })

  it('切换会话中止上一会话的本地 SSE', () => {
    expect(stream).toContain('activeRef')
    expect(stream).toMatch(/active\.sessionId !== selectedId[\s\S]*?active\.controller\.abort\(\)/)
    expect(stream).toContain('selectedIdRef.current === sessionId')
  })

  it('发送与重新生成都把 AbortSignal 传给接口', () => {
    expect(stream).toContain('controller.signal')
    expect(stream.match(/controller\.signal/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it('会话页把后端运行状态传给输入区并轮询', () => {
    expect(page).toContain('running={sessionRunning}')
    expect(page).toContain('item.runtimeState ===')
    expect(page).toContain('refreshHistory')
  })

  it('切换回运行中的会话会继续轮询实时进度', () => {
    // SSE 已断开时由 /live 快照与历史轮询补齐进度，避免只看到静止轮次。
    expect(stream).toContain('getChatLive')
    expect(page).toContain('mergeLiveMessages')
    expect(page).toContain('sessionLive')
  })

  it('没有正文的轮次给出可见说明与重新生成入口', () => {
    const turnView = readFileSync(join(SESSIONS, 'components/TurnView.tsx'), 'utf8')
    expect(turnView).toContain('turnOutcome')
    expect(turnView).toContain('未返回正文')
    expect(turnView).toContain('重新生成')
    expect(turnView).toContain('fallbackError')
  })
})
