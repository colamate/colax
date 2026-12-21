/**
 * @name useSessionJobs.ts
 * @description 读取会话后台任务列表；消息变化或运行中定时刷新。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { BackgroundJob } from '../../../../widgets/api/interface/sessions'

/** 读取会话后台任务列表；消息变化或运行中定时刷新。 */
export function useSessionJobs(
  selectedId: string | null,
  refreshKey: number,
  running: boolean,
): readonly BackgroundJob[] {
  const [jobs, setJobs] = useState<BackgroundJob[]>([])

  useEffect(() => {
    if (selectedId === null) {
      setJobs([])
      return undefined
    }
    let active = true
    const load = (): void => {
      api
        .listJobs(selectedId)
        .then((result) => {
          if (active) setJobs(result.jobs)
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

  return jobs
}
