/**
 * @name useSessionPolling.ts
 * @description 会话运行状态轮询：
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useRef } from 'react'

/**
 * 会话运行状态轮询：
 * - 流式输出或后端运行中时刷新会话列表，拿到最新 running/error 状态；
 * - 后台回合结束后回读一次历史消息；
 * - 外部触发的运行中回合持续回读已落库的思考/工具进度。
 */
export function useSessionPolling(options: {
  streaming: boolean
  sessionRunning: boolean
  anyRunning: boolean
  loadSessions: () => Promise<void>
  refreshHistory: () => void
}): void {
  const { streaming, sessionRunning, anyRunning, loadSessions, refreshHistory } = options
  const wasStreaming = useRef(false)
  const wasRunning = useRef(false)

  useEffect(() => {
    if (streaming || sessionRunning || anyRunning) {
      wasStreaming.current = true
      void loadSessions()
      const timer = window.setInterval(() => {
        void loadSessions()
      }, 2500)
      return () => window.clearInterval(timer)
    }
    if (wasStreaming.current) {
      wasStreaming.current = false
      void loadSessions()
    }
    return undefined
  }, [streaming, sessionRunning, anyRunning, loadSessions])

  // 后台回合结束后回读消息；本地 SSE 在切换会话时已断开。
  useEffect(() => {
    if (sessionRunning) {
      wasRunning.current = true
      return
    }
    if (wasRunning.current) {
      wasRunning.current = false
      refreshHistory()
    }
  }, [sessionRunning, refreshHistory])

  // 后台回合运行中：持续回读已落库的思考/工具，配合实时快照形成完整进度。
  useEffect(() => {
    if (!sessionRunning || streaming) return undefined
    const timer = window.setInterval(() => {
      refreshHistory()
    }, 2500)
    return () => window.clearInterval(timer)
  }, [sessionRunning, streaming, refreshHistory])
}
