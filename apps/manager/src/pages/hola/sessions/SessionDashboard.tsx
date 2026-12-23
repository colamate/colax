/**
 * @name SessionDashboard.tsx
 * @description Hola 会话看板页：加载当日/按日/按周/按月的会话指标，粒度同步 URL query。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'

import { updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { DashboardGranularity, DashboardSummary } from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { MetricDashboard } from '@pages/hola/components/MetricDashboard'

function parseGranularity(raw: string | null): DashboardGranularity {
  if (raw === 'today' || raw === 'week' || raw === 'month' || raw === 'day') return raw
  return 'day'
}

/** Hola 会话看板页：加载当日/按日/按周/按月的会话指标，粒度同步 URL query。 */
export function SessionDashboard(props: { token: string }): ReactElement {
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const granularity = parseGranularity(params.get('granularity'))
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api
      .sessionDashboard(props.token, granularity)
      .then((result) => {
        if (cancelled) return
        setSummary(result)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, granularity])

  return (
    <MetricDashboard
      summary={summary}
      granularity={granularity}
      onGranularityChange={(next) => updateQuery({ granularity: next })}
      loading={loading}
      error={error}
      onDismissError={() => setError(null)}
    />
  )
}
