/**
 * @name TrajectoryOverview.tsx
 * @description 轨迹时间概览：三个泳道展示输入、模型与工具的真实起止位置。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import {
  TIMELINE_LANES,
  timelinePercent,
  type TrajectoryTimeline,
  type TrajectoryTimelineSpan,
} from '@pages/sessions/lib/trajectory-timeline'
import { formatTrajectoryDuration } from '@pages/sessions/lib/trajectory'
import styles from '@pages/sessions/components/trajectory/TrajectoryOverview.module.css'

const KIND_CLASS: Record<TrajectoryTimelineSpan['kind'], string | undefined> = {
  user: styles.user,
  stop: styles.stop,
  reasoning: styles.reasoning,
  assistant: styles.assistant,
  tool: styles.tool,
}

/**
 * 轨迹时间概览：三个泳道展示输入、模型与工具的真实起止位置。
 *
 * @param props.timeline 时间线投影
 * @param props.mode 时间线模式，用于提示文案
 * @param props.selectedId 当前选中的记录 id
 * @param props.onSelect 选中记录
 * @returns 时间概览
 */
export function TrajectoryOverview(props: {
  timeline: TrajectoryTimeline
  mode: 'sequence' | 'duration'
  selectedId: string | null
  onSelect: (id: string) => void
}): ReactElement {
  return (
    <div className={`wgt-TrajectoryOverview ${styles.root}`} role="region" aria-label="轨迹时间线">
      <div className={styles.head}>
        <span className={styles.title}>时间概览</span>
        <span className={styles.hint}>
          {props.mode === 'sequence' ? '按操作顺序' : '按真实耗时'}
        </span>
      </div>
      <div className={styles.lanes}>
        {TIMELINE_LANES.map((label, lane) => (
          <div key={label} className={styles.laneRow}>
            <span className={styles.laneLabel}>{label}</span>
            <div className={styles.track}>
              {props.timeline.spans
                .filter((span) => span.lane === lane)
                .map((span) => {
                  const box = timelinePercent(span.start, span.end, props.timeline.domain)
                  return (
                    <button
                      key={span.id}
                      type="button"
                      className={cx(
                        styles.block,
                        KIND_CLASS[span.kind],
                        span.id === props.selectedId && styles.blockSelected,
                      )}
                      style={box}
                      title={`${span.label || '记录'} · ${formatTrajectoryDuration(
                        span.durationMs,
                      )}`}
                      aria-label={`${span.label || '记录'}，耗时 ${formatTrajectoryDuration(
                        span.durationMs,
                      )}`}
                      onClick={() => props.onSelect(span.id)}
                    />
                  )
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
