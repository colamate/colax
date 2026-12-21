/**
 * @name TrajectoryPanel.tsx
 * @description 轨迹视图：时间线概览 + 按轮次组织的只读记录表 + 右侧详情。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useMemo, useState, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Spinner } from '@widget/ui/spinner'
import { useTrajectoryEvents } from '@pages/sessions/module/trajectory/useTrajectoryEvents'
import {
  buildTrajectory,
  filterTrajectory,
  formatTrajectoryDuration,
  type TrajectoryRecord,
} from '@pages/sessions/lib/trajectory'
import {
  deriveTrajectoryTimeline,
  findTrajectoryRecord,
  type TrajectoryTimelineMode,
} from '@pages/sessions/lib/trajectory-timeline'
import { TrajectoryOverview } from '@pages/sessions/components/trajectory/TrajectoryOverview'
import { TrajectoryLedger } from '@pages/sessions/components/trajectory/TrajectoryLedger'
import { TrajectoryInspector } from '@pages/sessions/components/trajectory/TrajectoryInspector'
import { TrajectoryToolbar } from '@pages/sessions/components/trajectory/TrajectoryToolbar'
import styles from '@pages/sessions/components/trajectory/TrajectoryPanel.module.css'

/**
 * 轨迹视图：时间线概览 + 按轮次组织的只读记录表 + 右侧详情。
 *
 * @param props.sessionId 当前会话
 * @param props.revision 消息变化计数，用于流结束后刷新
 * @param props.streaming 是否正在生成
 * @returns 轨迹视图
 */
export function TrajectoryPanel(props: {
  sessionId: string
  revision: number
  streaming: boolean
}): ReactElement {
  const { events, loading, error, reload } = useTrajectoryEvents({
    sessionId: props.sessionId,
    active: true,
    revision: props.revision,
    streaming: props.streaming,
  })
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<TrajectoryTimelineMode>('sequence')
  const [toolsCollapsed, setToolsCollapsed] = useState(false)
  const [collapsedTurns, setCollapsedTurns] = useState<ReadonlySet<number>>(() => new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const model = useMemo(() => buildTrajectory(events), [events])
  const turns = useMemo(() => filterTrajectory(model, query), [model, query])
  const timeline = useMemo(() => deriveTrajectoryTimeline(model, mode), [model, mode])
  const selected: TrajectoryRecord | null = findTrajectoryRecord(model, selectedId)

  // 切换会话时重置视图状态，避免把上一会话的折叠与选中带过来。
  useEffect(() => {
    setQuery('')
    setCollapsedTurns(new Set())
    setToolsCollapsed(false)
    setSelectedId(null)
  }, [props.sessionId])

  // 事件刷新后选中的记录可能已被删除（例如会话回滚）。
  useEffect(() => {
    if (selectedId !== null && findTrajectoryRecord(model, selectedId) === null) {
      setSelectedId(null)
    }
  }, [model, selectedId])

  const allCollapsed =
    model.turns.length > 0 && model.turns.every((turn) => collapsedTurns.has(turn.turn))

  const toggleAllTurns = (): void => {
    if (allCollapsed) {
      setCollapsedTurns(new Set())
      return
    }
    setCollapsedTurns(new Set(model.turns.map((turn) => turn.turn)))
  }

  const toggleTurn = (turn: number): void => {
    setCollapsedTurns((current) => {
      const next = new Set(current)
      if (next.has(turn)) next.delete(turn)
      else next.add(turn)
      return next
    })
  }

  return (
    <div className={`wgt-TrajectoryPanel ${styles.root}`}>
      <TrajectoryToolbar
        actualDuration={mode === 'duration'}
        onActualDurationChange={(value) => setMode(value ? 'duration' : 'sequence')}
        turnsCollapsed={allCollapsed}
        onToggleTurns={toggleAllTurns}
        toolsCollapsed={toolsCollapsed}
        onToggleTools={() => setToolsCollapsed((value) => !value)}
        query={query}
        onQueryChange={setQuery}
        refreshing={loading}
        onRefresh={reload}
      />

      {timeline !== null && (
        <TrajectoryOverview
          timeline={timeline}
          mode={mode}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      )}

      <div className={styles.body}>
        <div className={styles.ledgerScroll}>
          {loading && events.length === 0 ? (
            <div className={styles.center}>
              <Spinner className={styles.spinner} />
            </div>
          ) : error !== null ? (
            <div className={styles.errorWrap}>
              <Alert variant="destructive">{error}</Alert>
            </div>
          ) : turns.length === 0 ? (
            <div className={styles.center}>
              <p className={styles.emptyTitle}>
                {query === '' ? '暂无轨迹记录' : '没有匹配的记录'}
              </p>
              <p className={styles.emptyHint}>
                {query === ''
                  ? '发送消息后，模型回复与工具调用会按轮次记录在这里。'
                  : '换个关键词试试，搜索会匹配参数与工具结果。'}
              </p>
            </div>
          ) : (
            <TrajectoryLedger
              turns={turns}
              collapsedTurns={collapsedTurns}
              toolsCollapsed={toolsCollapsed}
              forceExpanded={query !== ''}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onToggleTurn={toggleTurn}
              onExpandTools={() => setToolsCollapsed(false)}
            />
          )}
        </div>

        {selected !== null && (
          <TrajectoryInspector
            key={selected.id}
            record={selected}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>

      <footer className={styles.stats}>
        <span>{model.stats.turns} 轮</span>
        <span>{model.stats.steps} 步</span>
        <span>{model.stats.tools} 个工具</span>
        {model.stats.errors > 0 && (
          <span className={styles.statsError}>{model.stats.errors} 个失败</span>
        )}
        <span>用时 {formatTrajectoryDuration(model.stats.spanMs)}</span>
        {props.streaming && <span className={styles.live}>正在记录</span>}
      </footer>
    </div>
  )
}
