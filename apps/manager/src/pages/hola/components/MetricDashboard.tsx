/**
 * @name MetricDashboard.tsx
 * @description Hola 运营看板通用视图：时间粒度切换、指标卡与时间趋势表。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement, ReactNode } from 'react'

import { Alert } from '@widget/ui/alert'
import { Card, CardContent } from '@widget/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@widget/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import type { DashboardGranularity, DashboardSummary } from '@widget/api/interface/hola'
import styles from '@pages/hola/hola.module.css'

const GRANULARITY_OPTIONS: Array<{ value: DashboardGranularity; label: string }> = [
  { value: 'today', label: '当日' },
  { value: 'day', label: '按日' },
  { value: 'week', label: '按周' },
  { value: 'month', label: '按月' },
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
  return (
    <Card>
      <CardContent className={styles.pageBody}>
        <div className={styles.dashboardToolbar}>
          <Tabs
            value={props.granularity}
            onValueChange={(value) => props.onGranularityChange(value as DashboardGranularity)}
          >
            <TabsList>
              {GRANULARITY_OPTIONS.map((option) => (
                <TabsTrigger
                  key={option.value}
                  value={option.value}
                  data-testid={`granularity-${option.value}`}
                >
                  {option.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value={props.granularity} />
          </Tabs>
          {props.extraToolbar}
        </div>

        {props.error !== null && (
          <Alert variant="destructive" onClose={props.onDismissError}>
            {props.error}
          </Alert>
        )}

        <div className={styles.metricGrid}>
          <div className={styles.metricCard} data-testid="metric-session-users">
            <span className={styles.metricLabel}>会话用户数</span>
            <strong className={styles.metricValue}>
              {props.loading && props.summary === null ? '—' : (props.summary?.totals.users ?? 0)}
            </strong>
            <span className={styles.metricHint}>所选时间范围内发起会话的独立用户数</span>
          </div>
          <div className={styles.metricCard} data-testid="metric-session-count">
            <span className={styles.metricLabel}>会话次数</span>
            <strong className={styles.metricValue}>
              {props.loading && props.summary === null
                ? '—'
                : (props.summary?.totals.sessions ?? 0)}
            </strong>
            <span className={styles.metricHint}>所选时间范围内创建的会话总数</span>
          </div>
        </div>

        <div className={styles.sectionTitle}>时间趋势</div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>时间</TableHead>
              <TableHead align="right">会话用户数</TableHead>
              <TableHead align="right">会话次数</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.summary === null || props.summary.points.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className={styles.empty}>
                  {props.loading ? '加载中…' : '暂无数据'}
                </TableCell>
              </TableRow>
            ) : (
              props.summary.points.map((point) => (
                <TableRow key={point.key} data-testid="dashboard-point">
                  <TableCell>{point.label}</TableCell>
                  <TableCell align="right" numeric>
                    {point.users}
                  </TableCell>
                  <TableCell align="right" numeric>
                    {point.sessions}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {props.children}
      </CardContent>
    </Card>
  )
}
