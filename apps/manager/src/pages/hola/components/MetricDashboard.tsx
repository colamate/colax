/**
 * @name MetricDashboard.tsx
 * @description Hola 运营看板通用视图（Ant Design Card/Segmented/Statistic/Table）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Alert, Card, Flex, Segmented, Statistic, Table, Typography } from 'antd'
import type { TableProps } from 'antd'
import type { ReactElement, ReactNode } from 'react'

import type {
  DashboardGranularity,
  DashboardPoint,
  DashboardSummary,
} from '@widget/api/interface/hola'
import styles from '@pages/hola/hola.module.css'

const GRANULARITY_OPTIONS: Array<{ value: DashboardGranularity; label: ReactElement }> = [
  { value: 'today', label: <span data-testid="granularity-today">当日</span> },
  { value: 'day', label: <span data-testid="granularity-day">按日</span> },
  { value: 'week', label: <span data-testid="granularity-week">按周</span> },
  { value: 'month', label: <span data-testid="granularity-month">按月</span> },
]

/**
 * Hola 运营看板通用视图：时间粒度切换、指标卡、时间趋势表与可选扩展区。
 *
 * @param props 看板数据、粒度状态、错误状态与工具栏扩展
 */
export function MetricDashboard(props: {
  summary: DashboardSummary | null
  granularity: DashboardGranularity
  onGranularityChange: (granularity: DashboardGranularity) => void
  loading: boolean
  error: string | null
  onDismissError: () => void
  extraToolbar?: ReactNode
  children?: ReactNode
}): ReactElement {
  const columns: TableProps<DashboardPoint>['columns'] = [
    { title: '时间', dataIndex: 'label', key: 'label' },
    { title: '会话用户数', dataIndex: 'users', key: 'users', align: 'right' },
    { title: '会话次数', dataIndex: 'sessions', key: 'sessions', align: 'right' },
  ]
  const points = props.summary?.points ?? []

  return (
    <Card>
      <Flex vertical gap={16}>
        <Flex wrap gap={12} align="center" justify="space-between">
          <Segmented<DashboardGranularity>
            value={props.granularity}
            onChange={props.onGranularityChange}
            options={GRANULARITY_OPTIONS}
          />
          {props.extraToolbar}
        </Flex>

        {props.error !== null && (
          <Alert
            type="error"
            showIcon
            title={props.error}
            closable={{ onClose: props.onDismissError }}
          />
        )}

        <div className={styles.metricGrid}>
          <Card data-testid="metric-session-users" className={styles.metricCard}>
            <Statistic
              title="会话用户数"
              value={
                props.loading && props.summary === null ? '—' : (props.summary?.totals.users ?? 0)
              }
            />
            <Typography.Text type="secondary" className={styles.metricHint}>
              所选时间范围内发起会话的独立用户数
            </Typography.Text>
          </Card>
          <Card data-testid="metric-session-count" className={styles.metricCard}>
            <Statistic
              title="会话次数"
              value={
                props.loading && props.summary === null
                  ? '—'
                  : (props.summary?.totals.sessions ?? 0)
              }
            />
            <Typography.Text type="secondary" className={styles.metricHint}>
              所选时间范围内创建的会话总数
            </Typography.Text>
          </Card>
        </div>

        <Typography.Title level={5} className={styles.sectionTitle}>
          时间趋势
        </Typography.Title>
        <Table<DashboardPoint>
          rowKey="key"
          size="medium"
          loading={props.loading}
          columns={columns}
          dataSource={points}
          pagination={false}
          onRow={() => ({ 'data-testid': 'dashboard-point' }) as React.HTMLAttributes<HTMLElement>}
          locale={{ emptyText: props.loading ? '加载中…' : '暂无数据' }}
        />

        {props.children}
      </Flex>
    </Card>
  )
}
