/**
 * @name chat-live.ts
 * @description 会话实时活动快照。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 会话实时活动快照。
 *
 * 前端切换会话或刷新后会主动断开 SSE；此时后端回合仍在继续。
 * 为了让用户在任意页面都能看到真实的流式进度，这里在进程内保留
 * “当前一条尚未落库的模型增量”（思考、正文、工具状态），
 * 由只读接口轮询读取。落库完成的片段会被清空，避免与历史消息重复。
 */
import type { ChatFrame } from '@widget/chat/chat.types.js'

/** 当前这一轮处于启动、生成还是空闲。 */
export type ChatLiveStatus = 'starting' | 'running' | 'idle'

/** 实时快照里的工具调用状态。 */
export interface ChatLiveTool {
  readonly callId: string
  readonly name: string
  readonly status: 'running' | 'done' | 'error'
}

/** 供前端轮询的实时活动快照。 */
export interface ChatLiveSnapshot {
  readonly status: ChatLiveStatus
  /** 尚未落库的思考增量。 */
  readonly reasoning: string
  /** 尚未落库的正文增量。 */
  readonly text: string
  readonly tools: readonly ChatLiveTool[]
  readonly updatedAt: number
}

interface MutableLive {
  status: ChatLiveStatus
  reasoning: string
  text: string
  tools: Map<string, ChatLiveTool>
  updatedAt: number
}

/** 单条缓冲上限：只保留尾部，防止超长回答把进程内存顶满。 */
const MAX_BUFFER_CHARS = 16_000

const snapshots = new Map<string, MutableLive>()

function ensure(sessionId: string): MutableLive {
  const existing = snapshots.get(sessionId)
  if (existing !== undefined) return existing
  const created: MutableLive = {
    status: 'starting',
    reasoning: '',
    text: '',
    tools: new Map(),
    updatedAt: Date.now(),
  }
  snapshots.set(sessionId, created)
  return created
}

/** 追加增量并截断到尾部上限。 */
function append(current: string, chunk: string): string {
  const next = current + chunk
  return next.length <= MAX_BUFFER_CHARS ? next : next.slice(next.length - MAX_BUFFER_CHARS)
}

/**
 * 记录一帧流式事件，驱动实时快照。
 *
 * 落库帧（assistant / reasoning）到达时清空对应缓冲：该段内容随后
 * 会通过历史接口返回，若不隔离会与轮询结果重复显示。
 *
 * @param sessionId 会话 id
 * @param frame 正在转发的 SSE 帧
 */
export function recordLiveFrame(sessionId: string, frame: ChatFrame): void {
  const live = ensure(sessionId)
  live.updatedAt = Date.now()
  switch (frame.type) {
    case 'status':
      live.status = frame.status
      return
    case 'assistant-delta':
      live.text = append(live.text, frame.text)
      return
    case 'assistant':
      live.text = ''
      return
    case 'reasoning-delta':
      live.reasoning = append(live.reasoning, frame.text)
      return
    case 'reasoning':
      live.reasoning = ''
      return
    case 'tool-call':
      live.tools.set(frame.callId, {
        callId: frame.callId,
        name: frame.name,
        status: 'running',
      })
      return
    case 'tool-result': {
      const tool = live.tools.get(frame.callId)
      if (tool !== undefined) {
        live.tools.set(frame.callId, {
          ...tool,
          status: frame.isError ? 'error' : 'done',
        })
      }
      return
    }
    case 'stopped':
    case 'error':
    case 'done':
      snapshots.delete(sessionId)
      return
    default:
      return
  }
}

/**
 * 结束会话的实时快照；回合异常退出时兜底清理。
 *
 * @param sessionId 会话 id
 */
export function clearLiveActivity(sessionId: string): void {
  snapshots.delete(sessionId)
}

/**
 * 读取实时活动快照。
 *
 * @param sessionId 会话 id
 * @returns 运行中的快照；空闲或已结束时为 null
 */
export function liveActivity(sessionId: string): ChatLiveSnapshot | null {
  const live = snapshots.get(sessionId)
  if (live === undefined) return null
  return {
    status: live.status,
    reasoning: live.reasoning,
    text: live.text,
    tools: [...live.tools.values()],
    updatedAt: live.updatedAt,
  }
}
