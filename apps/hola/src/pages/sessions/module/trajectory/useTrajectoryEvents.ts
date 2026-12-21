/**
 * @name useTrajectoryEvents.ts
 * @description 拉取会话原始事件，供轨迹视图投影。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import { describe } from '../../../../widgets/lib/describe-error'
import type { SessionEvent } from '../../../../widgets/api/interface/sessions'

/**
 * 拉取会话原始事件，供轨迹视图投影。
 *
 * 流式期间不跟随每个 token 重新请求；流结束后由 `revision`（消息条数）触发一次刷新。
 *
 * @param options.sessionId 当前会话 id
 * @param options.active 轨迹视图是否可见
 * @param options.revision 已落库消息的变化计数
 * @param options.streaming 是否正在流式生成
 * @returns 事件、加载态、错误与手动刷新
 */
export function useTrajectoryEvents(options: {
  sessionId: string | null
  active: boolean
  revision: number
  streaming: boolean
}): {
  events: SessionEvent[]
  loading: boolean
  error: string | null
  reload: () => void
} {
  const { sessionId, active, revision, streaming } = options
  const [events, setEvents] = useState<SessionEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState(0)
  const tokenRef = useRef(0)
  // 流式期间冻结 revision，避免每个 token 都发起一次事件拉取。
  const settledRevision = streaming ? -1 : revision

  useEffect(() => {
    if (!active || sessionId === null) {
      setEvents([])
      setLoading(false)
      setError(null)
      return
    }
    const token = ++tokenRef.current
    setLoading(true)
    setError(null)
    api
      .listEvents(sessionId)
      .then((result) => {
        if (token === tokenRef.current) setEvents(result.events)
      })
      .catch((caught: unknown) => {
        if (token === tokenRef.current) setError(describe(caught))
      })
      .finally(() => {
        if (token === tokenRef.current) setLoading(false)
      })
  }, [active, sessionId, settledRevision, manual])

  const reload = useCallback(() => setManual((value) => value + 1), [])

  return { events, loading, error, reload }
}
