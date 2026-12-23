/**
 * @name OperatorDashboard.tsx
 * @description 运营商看板页：按粒度查看总体指标与各运营商会话拆分，筛选同步 URL query。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'

import { updateQuery, useManagerLocation } from '@common/config/router'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { api } from '@widget/api/api'
import type {
  DashboardGranularity,
  OperatorDashboardSummary,
  OperatorItem,
} from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { MetricDashboard } from '@pages/hola/components/MetricDashboard'
import styles from '@pages/hola/hola.module.css'

const ALL_OPERATORS = '__all'

function parseGranularity(raw: string | null): DashboardGranularity {
  if (raw === 'today' || raw === 'week' || raw === 'month' || raw === 'day') return raw
  return 'day'
}

/** 运营商看板页：按粒度查看总体指标与各运营商会话拆分，筛选同步 URL query。 */
export function OperatorDashboard(props: { token: string }): ReactElement {
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const granularity = parseGranularity(params.get('granularity'))
  const operatorFilter = params.get('operatorId') ?? ALL_OPERATORS
  const [operators, setOperators] = useState<OperatorItem[]>([])
  const [summary, setSummary] = useState<OperatorDashboardSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .listOperators(props.token, { page: 1, pageSize: 100 })
      .then((result) => {
        if (!cancelled) setOperators(result.items)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [props.token])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api
      .operatorDashboard(
        props.token,
        granularity,
        operatorFilter === ALL_OPERATORS ? undefined : operatorFilter,
      )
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
  }, [props.token, granularity, operatorFilter])

  return (
    <MetricDashboard
      summary={summary}
      granularity={granularity}
      onGranularityChange={(next) => updateQuery({ granularity: next })}
      loading={loading}
      error={error}
      onDismissError={() => setError(null)}
      extraToolbar={
        <Select
          value={operatorFilter}
          onValueChange={(value) =>
            updateQuery({ operatorId: value === ALL_OPERATORS ? undefined : String(value) })
          }
        >
          <SelectTrigger className={styles.wideSelect} data-testid="operator-dashboard-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_OPERATORS}>全部运营商</SelectItem>
            {operators.map((operator) => (
              <SelectItem key={operator.id} value={operator.id}>
                {operator.name} · {operator.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      {summary !== null && (
        <>
          <div className={styles.sectionTitle}>运营商拆分</div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>运营商</TableHead>
                <TableHead>编码</TableHead>
                <TableHead align="right">会话用户数</TableHead>
                <TableHead align="right">会话次数</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.breakdown.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className={styles.empty}>
                    暂无运营商数据
                  </TableCell>
                </TableRow>
              ) : (
                summary.breakdown.map((item) => (
                  <TableRow
                    key={item.operatorId ?? 'unassigned'}
                    data-testid="operator-breakdown-row"
                  >
                    <TableCell>{item.operatorName}</TableCell>
                    <TableCell className={styles.mono}>{item.operatorCode ?? '—'}</TableCell>
                    <TableCell align="right" numeric>
                      {item.users}
                    </TableCell>
                    <TableCell align="right" numeric>
                      {item.sessions}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </>
      )}
    </MetricDashboard>
  )
}
