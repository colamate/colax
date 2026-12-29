/**
 * @name OperatorDashboard.tsx
 * @description 运营商看板页（Ant Design Select/Table）：粒度与运营商筛选同步 URL query。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ShopOutlined } from '@ant-design/icons'
import { Select, Table } from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type {
  DashboardGranularity,
  OperatorBreakdown,
  OperatorDashboardSummary,
  OperatorItem,
} from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { MetricDashboard } from '@pages/hola/components/MetricDashboard'
import { SectionCard } from '@widget/module/page-frame/pageFrame'
import { useMediaQuery } from '@widget/lib/use-media-query'
import styles from '@pages/hola/hola.module.css'

const ALL_OPERATORS = '__all'

function parseGranularity(raw: string | null): DashboardGranularity {
  if (raw === 'today' || raw === 'week' || raw === 'month' || raw === 'day') return raw
  return 'day'
}

/** 运营商看板页：按粒度查看总体指标与各运营商会话拆分，筛选同步 URL query。 */
export function OperatorDashboard(props: { token: string }): ReactElement {
  const compact = useMediaQuery('(max-width: 1023px)')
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

  const columns: TableProps<OperatorBreakdown>['columns'] = [
    {
      title: <span className={styles.cellNowrap}>运营商</span>,
      dataIndex: 'operatorName',
      key: 'operatorName',
      width: compact ? undefined : 240,
      ellipsis: true,
    },
    {
      title: <span className={styles.cellNowrap}>编码</span>,
      dataIndex: 'operatorCode',
      key: 'operatorCode',
      width: compact ? undefined : 160,
      ellipsis: true,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: <span className={styles.cellNowrap}>会话用户数</span>,
      dataIndex: 'users',
      key: 'users',
      width: compact ? undefined : 160,
      align: 'right',
    },
    {
      title: <span className={styles.cellNowrap}>会话次数</span>,
      dataIndex: 'sessions',
      key: 'sessions',
      width: compact ? undefined : 160,
      align: 'right',
    },
  ]

  return (
    <MetricDashboard
      summary={summary}
      granularity={granularity}
      onGranularityChange={(next) => updateQuery({ granularity: next })}
      loading={loading}
      error={error}
      onDismissError={() => setError(null)}
      extraToolbar={
        <div data-testid="operator-dashboard-filter" className={styles.filterSelectWrap}>
          <Select
            value={operatorFilter}
            aria-label="按运营商筛选看板数据"
            className={styles.filterSelect}
            onChange={(value) =>
              updateQuery({ operatorId: value === ALL_OPERATORS ? undefined : String(value) })
            }
            options={[
              { value: ALL_OPERATORS, label: '全部运营商' },
              ...operators.map((operator) => ({
                value: operator.id,
                label: `${operator.name} · ${operator.code}`,
              })),
            ]}
          />
        </div>
      }
    >
      {summary !== null && (
        <SectionCard
          icon={<ShopOutlined aria-hidden="true" />}
          title="运营商拆分"
          meta={`共 ${summary.breakdown.length} 个运营商`}
        >
          <Table<OperatorBreakdown>
            rowKey={(item) => item.operatorId ?? 'unassigned'}
            size="medium"
            columns={compact ? columns.filter((col) => col.key !== 'operatorCode') : columns}
            dataSource={summary.breakdown}
            pagination={false}
            scroll={compact ? undefined : { x: 720 }}
            onRow={() =>
              ({ 'data-testid': 'operator-breakdown-row' }) as React.HTMLAttributes<HTMLElement>
            }
            locale={{ emptyText: '暂无运营商数据' }}
          />
        </SectionCard>
      )}
    </MetricDashboard>
  )
}
