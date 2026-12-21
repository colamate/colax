/**
 * @name useReferenceCandidates.ts
 * @description 组装 `@` 补全候选：按查询词列举工作区目录（支持 `dir/` 下钻）+ 会话引用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useMemo, useRef, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { SessionItem } from '../../../../widgets/api/interface/sessions'
import type { WorkspaceEntry } from '../../../../widgets/api/interface/workspace'
import {
  fileReferenceCandidates,
  groupReferenceCandidates,
  sessionReferenceCandidates,
  splitDirectoryQuery,
  type ReferenceGroup,
} from '../../lib/input-references'

/**
 * 组装 `@` 补全候选：按查询词列举工作区目录（支持 `dir/` 下钻）+ 会话引用。
 * 文件列表按目录缓存；无会话或接口失败时降级为空文件候选，仍保留会话候选。
 */
export function useReferenceCandidates(options: {
  active: boolean
  sessionId: string | null
  query: string
  sessions: readonly SessionItem[]
}): { loading: boolean; groups: readonly ReferenceGroup[] } {
  const { active, sessionId, query, sessions } = options
  const cacheRef = useRef(new Map<string, WorkspaceEntry[]>())
  const [entries, setEntries] = useState<WorkspaceEntry[]>([])
  const [loading, setLoading] = useState(false)
  const { directory, prefix } = splitDirectoryQuery(query)

  useEffect(() => {
    if (!active || sessionId === null) {
      setEntries([])
      setLoading(false)
      return undefined
    }
    const key = directory ?? ''
    const cached = cacheRef.current.get(key)
    if (cached !== undefined) {
      setEntries(cached)
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    api
      .listWorkspace(sessionId, directory)
      .then((listing) => {
        cacheRef.current.set(key, listing.entries)
        if (!cancelled) setEntries(listing.entries)
      })
      .catch(() => {
        if (!cancelled) setEntries([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [active, sessionId, directory])

  const groups = useMemo(() => {
    if (!active) return []
    const files = fileReferenceCandidates(entries, prefix)
    const sessionItems = sessionReferenceCandidates(sessions, query)
    return groupReferenceCandidates(files, sessionItems)
  }, [active, entries, prefix, sessions, sessionId, query])

  return { loading, groups }
}
