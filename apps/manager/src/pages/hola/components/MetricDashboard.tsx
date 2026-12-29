/**
 * @name MetricDashboard.tsx
 * @description Hola 运营看板通用视图（Ant Design Card/Segmented/Statistic/Table）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { LineChartOutlined } from '@ant-design/icons'
import { Alert, Card, Segmented, Statistic, Table, Typography } from 'antd'
import type { TableProps } from 'antd'
import type { ReactElement, ReactNode } from 'react'

import type {
  DashboardGranularity,
  DashboardPoint,
  DashboardSummary,
} from '@widget/api/interface/hola'
import {
  CARD_BODY_STYLE,
  CARD_ROOT_STYLE,
  COMPACT_CARD_BODY_STYLE,
  PRIMARY_CARD_ROOT_STYLE,
} from '@pages/hola/components/dashboard-style'
import { PageToolbar, SectionCard } from '@widget/module/page-frame/pageFrame'
import { useMediaQuery } from '@widget/lib/use-media-query'
import styles from '@pages/hola/hola.module.css'

const GRANULARITY_OPTIONS: Array<{ value: DashboardGranularity; label: ReactElement }> = [
  { value: 'today', label: <span data-testid="granularity-today">当日</span> },
  { value: 'day', label: <span data-testid="granularity-day">按日</span> },
  { value: 'week', label: <span data-testid="granularity-week">按周</span> },
  { value: 'month', label: <span data-testid="granularity-month">按月</span> },
]

const STATISTIC_HEADER_STYLE = { paddingBottom: 'var(--sp-2)' } as const
const STATISTIC_TITLE_STYLE = {
  fontSize: 'var(--fs-sm)',
  fontWeight: 500,
  lineHeight: 'var(--lh-snug)',
  color: 'var(--c-fg-2)',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
} as const
const STATISTIC_VALUE_BASE_STYLE = {
  lineHeight: 'var(--lh-none)',
  fontVariantNumeric: 'tabular-nums',
} as const
const STATISTIC_VALUE_PRIMARY_STYLE = {
  ...STATISTIC_VALUE_BASE_STYLE,
  fontSize: 'var(--fs-2xl)',
  fontWeight: 600,
  color: 'var(--c-fg)',
} as const
const STATISTIC_VALUE_SECONDARY_STYLE = {
  ...STATISTIC_VALUE_BASE_STYLE,
  fontSize: 'var(--fs-xl)',
  fontWeight: 500,
  color: 'var(--c-fg-2)',
} as const

/**
 * 加载首帧以占位符代替 0，避免把「尚未加载」误读为真实零值。
 *
 * @param loading 是否处于请求中
 * @param hasSummary 是否已有统计结果
 * @param value 指标数值
 * @returns 展示值
 */
function displayValue(loading: boolean, hasSummary: boolean, value: number): string | number {
  return loading && !hasSummary ? '—' : value
}

/**
 * Hola 运营看板通用视图：时间粒度切换、主次指标卡、时间趋势表与可选扩展区。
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
  const compact = useMediaQuery('(max-width: 1023px)')
  const columns: TableProps<DashboardPoint>['columns'] = [
    {
      title: <span className={styles.cellNowrap}>时间</span>,
      dataIndex: 'label',
      key: 'label',
      width: compact ? undefined : 260,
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
  const points = props.summary?.points ?? []
  const hasSummary = props.summary !== null

  return (
    <div className={styles.dashboard}>
      <PageToolbar
        filters={
          <Segmented<DashboardGranularity>
            value={props.granularity}
            onChange={props.onGranularityChange}
            options={GRANULARITY_OPTIONS}
          />
        }
        actions={props.extraToolbar}
      />

      {props.error !== null && (
        <Alert
          type="error"
          showIcon
          title={props.error}
          closable={{ onClose: props.onDismissError }}
        />
      )}

      <div className={styles.metricGrid}>
        <Card
          data-testid="metric-session-users"
          className={styles.metricCard}
          styles={{
            root: CARD_ROOT_STYLE,
            body: compact ? COMPACT_CARD_BODY_STYLE : CARD_BODY_STYLE,
          }}
        >
          <div className={styles.metricBody}>
            <Statistic
              title="会话用户数"
              value={displayValue(props.loading, hasSummary, props.summary?.totals.users ?? 0)}
              styles={{
                header: STATISTIC_HEADER_STYLE,
                title: STATISTIC_TITLE_STYLE,
                content: STATISTIC_VALUE_SECONDARY_STYLE,
              }}
            />
            <Typography.Text
              type="secondary"
              className={styles.metricHint}
              title="所选时间范围内发起会话的独立用户数"
            >
              所选时间范围内发起会话的独立用户数
            </Typography.Text>
          </div>
        </Card>

        <Card
          data-testid="metric-session-count"
          className={styles.metricCard}
          styles={{
            root: PRIMARY_CARD_ROOT_STYLE,
            body: compact ? COMPACT_CARD_BODY_STYLE : CARD_BODY_STYLE,
          }}
        >
          <div className={styles.metricBody}>
            <Statistic
              title="会话次数"
              value={displayValue(props.loading, hasSummary, props.summary?.totals.sessions ?? 0)}
              styles={{
                header: STATISTIC_HEADER_STYLE,
                title: STATISTIC_TITLE_STYLE,
                content: STATISTIC_VALUE_PRIMARY_STYLE,
              }}
            />
            <Typography.Text
              type="secondary"
              className={styles.metricHint}
              title="所选时间范围内创建的会话总数"
            >
              所选时间范围内创建的会话总数
            </Typography.Text>
          </div>
        </Card>
      </div>

      <SectionCard
        icon={<LineChartOutlined aria-hidden="true" />}
        title="时间趋势"
        meta={`共 ${points.length} 个周期`}
      >
        <Table<DashboardPoint>
          rowKey="key"
          size="medium"
          loading={props.loading}
          columns={columns}
          dataSource={points}
          pagination={false}
          scroll={compact ? undefined : { x: 580 }}
          onRow={() => ({ 'data-testid': 'dashboard-point' }) as React.HTMLAttributes<HTMLElement>}
          locale={{ emptyText: props.loading ? '加载中…' : '暂无数据' }}
        />
      </SectionCard>

      {props.children}
    </div>
  )
}
