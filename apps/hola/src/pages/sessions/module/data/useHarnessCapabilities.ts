/**
 * @name useHarnessCapabilities.ts
 * @description 读取 Harness 能力面声明；失败时降级为空列表并返回错误文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { HarnessCapability } from '../../../../widgets/api/interface/harness'
import { describe } from '../../../../widgets/lib/describe-error'

/** 读取 Harness 能力面声明；失败时降级为空列表并返回错误文案。 */
export function useHarnessCapabilities(): {
  loading: boolean
  capabilities: readonly HarnessCapability[]
  error: string | null
} {
  const [capabilities, setCapabilities] = useState<readonly HarnessCapability[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api
      .status()
      .then((result) => {
        if (!active) return
        setCapabilities(result.harness.capabilities)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (active) setError(describe(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return { loading, capabilities, error }
}
