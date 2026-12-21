/**
 * @name useSessionSubagents.ts
 * @description 读取会话子代理活动列表；消息变化或运行中定时刷新，历史刷新后仍可恢复。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { SubagentSummary } from '../../../../widgets/api/interface/sessions'

/**
 * 读取会话子代理活动列表；消息变化或运行中定时刷新，历史刷新后仍可恢复。
 *
 * @param selectedId 当前会话 id
 * @param refreshKey 消息数量等变化信号
 * @param running 会话是否运行中
 */
export function useSessionSubagents(
  selectedId: string | null,
  refreshKey: number,
  running: boolean,
): readonly SubagentSummary[] {
  const [subagents, setSubagents] = useState<SubagentSummary[]>([])

  useEffect(() => {
    if (selectedId === null) {
      setSubagents([])
      return undefined
    }
    let active = true
    const load = (): void => {
      api
        .listSubagents(selectedId)
        .then((result) => {
          if (active) setSubagents(result.subagents)
        })
        .catch(() => undefined)
    }
    load()
    if (!running) {
      return () => {
        active = false
      }
    }
    const timer = window.setInterval(load, 2500)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [selectedId, refreshKey, running])

  return subagents
}
