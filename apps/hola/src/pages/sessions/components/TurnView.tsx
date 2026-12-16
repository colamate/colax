/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  CircleAlert,
  CircleCheck,
  Copy,
  Loader2,
  RefreshCw,
  Square,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { useState, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Markdown } from '@/widgets/ui/markdown'
import { cx } from '@/widgets/lib/cx'
import {
  turnOutcome,
  turnText,
  type AssistantTurn,
  type ProcessRow,
  type TurnOutcome,
} from '../../../widgets/lib/chat-turns'
import { formatDurationMs, timeLabel } from '../../../widgets/lib/format'
import styles from './ProcessRows.module.css'
import { ProcessGroupView } from './ProcessGroupView'

function turnDuration(turn: AssistantTurn, now: number): string | null {
  if (turn.completed) return turn.durationMs === null ? null : formatDurationMs(turn.durationMs)
  const started = Date.parse(turn.startedAt)
  if (!Number.isFinite(started)) return null
  return formatDurationMs(Math.max(0, now - started))
}

/** 轮次头的状态文案：失败与空结果必须说清楚，不能只显示“已完成”。 */
function statusLabel(outcome: TurnOutcome): string {
  if (outcome === 'running') return '正在生成'
  if (outcome === 'error') return '运行失败'
  if (outcome === 'stopped') return '已停止'
  if (outcome === 'empty') return '未返回正文'
  return '已完成'
}

/** 轮次头的状态图标。 */
function StatusIcon(props: { outcome: TurnOutcome }): ReactElement {
  if (props.outcome === 'running') return <Loader2 className={styles.spinning} />
  if (props.outcome === 'stopped') return <Square />
  if (props.outcome === 'reply') return <CircleCheck />
  return <CircleAlert />
}

/**
 * 一轮助手回复：过程控制头、过程组、阶段回复与操作页脚。
 * 过程组默认收起（进行中/失败/空结果除外）、回复始终可见，工具与思考可逐行展开。
 */
export function TurnView(props: {
  turn: AssistantTurn
  now: number
  streaming: boolean
  /** 是否最后一轮：只有它能承接“重新生成”与会话级失败原因。 */
  isLast: boolean
  /** 会话级失败原因：本轮没有正文时用来解释发生了什么。 */
  fallbackError: string | null
  onCopyText: (text: string) => void
  onRegenerate: () => void
}): ReactElement {
  const { turn } = props
  const now = props.now
  const [turnOverride, setTurnOverride] = useState<boolean | null>(null)
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>({})
  const [rowOverrides, setRowOverrides] = useState<Record<string, boolean>>({})
  const groups = turn.parts.filter(
    (part): part is Extract<(typeof turn.parts)[number], { kind: 'group' }> =>
      part.kind === 'group',
  )
  const hasProcess = groups.length > 0
  const outcome = turnOutcome(turn)
  const hasReply = turn.parts.some((part) => part.kind === 'reply')
  let replyModel: string | null = null
  for (const part of turn.parts) {
    if (part.kind === 'reply' && part.message.model !== undefined && part.message.model !== null) {
      replyModel = part.message.model
    }
  }
  // 与 Harness 一致：运行中只保留尾部单一状态；过程头在轮次结束后才出现。
  const showHead = turn.completed && (hasProcess || (outcome !== 'reply' && turn.user !== null))
  // 失败与空结果默认展开过程，让用户能直接看到最后一轮实际发生了什么。
  const turnOpen = turnOverride ?? (!turn.completed || outcome === 'empty' || outcome === 'error')
  const duration = turnDuration(turn, now)
  const conclusion = turnText(turn)
  const completionSeconds =
    turn.completed &&
    turn.user !== null &&
    hasReply &&
    turn.durationMs !== null &&
    Number.isFinite(turn.durationMs)
      ? (Math.max(0, turn.durationMs) / 1000).toFixed(1)
      : null
  const outcomeDetail = turn.error?.text ?? (props.isLast ? props.fallbackError : null)
  // 后端始终重新生成“最后一条用户消息”，因此入口只挂在最后一轮。
  const isRegenerateTarget = !props.streaming && props.isLast && turn.user !== null

  return (
    <div className={cx('wgt-TurnView', styles.turn)}>
      {showHead && (
        <div className={styles.turnHead}>
          <button
            type="button"
            className={styles.turnToggle}
            aria-expanded={turnOpen}
            onClick={() => setTurnOverride(!turnOpen)}
          >
            <span
              className={cx(
                styles.turnState,
                outcome === 'running' && styles.turnStateLive,
                (outcome === 'error' || outcome === 'empty') && styles.turnStateWarn,
              )}
            >
              <StatusIcon outcome={outcome} />
            </span>
            <span>
              {statusLabel(outcome)}
              {duration !== null && `，用时 ${duration}`}
            </span>
            <span className={styles.turnChevron}>
              {turnOpen ? <ChevronDown /> : <ChevronRight />}
            </span>
          </button>
        </div>
      )}

      {turnOpen &&
        groups.map((part) => (
          <ProcessGroupView
            key={part.group.key}
            group={part.group}
            open={groupOverrides[part.group.key] ?? !turn.completed}
            rowOpen={(key) => rowOverrides[key] ?? false}
            onToggle={() =>
              setGroupOverrides((current) => ({
                ...current,
                [part.group.key]: !(current[part.group.key] ?? !turn.completed),
              }))
            }
            onToggleRow={(row: ProcessRow) =>
              setRowOverrides((current) => ({
                ...current,
                [row.key]: !(current[row.key] ?? false),
              }))
            }
          />
        ))}

      {turn.parts.map((part) =>
        part.kind === 'reply' ? (
          <div key={`reply-${part.message.id}`} className={styles.reply}>
            <Markdown>{part.message.text}</Markdown>
          </div>
        ) : null,
      )}

      {turn.stopped !== null && (
        <div className={styles.stopped}>
          <Square />
          {turn.stopped.text || '已停止生成'}
        </div>
      )}

      {outcome === 'error' && (
        <div className={styles.outcomeError} data-testid="turn-error">
          <CircleAlert />
          <span>{outcomeDetail ?? '本轮运行失败，请稍后重试。'}</span>
        </div>
      )}

      {outcome === 'empty' && (
        <div className={styles.outcome} data-testid="turn-empty">
          <CircleAlert />
          <span>{outcomeDetail ?? '模型本轮没有返回正文。'}</span>
          <span className={styles.outcomeHint}>可以重新生成，或换一种问法。</span>
        </div>
      )}

      {turn.completed && (
        <div className={styles.turnMeta}>
          <span>{timeLabel(turn.endedAt)}</span>
          {completionSeconds !== null && (
            <span data-testid="message-duration">完成 · {completionSeconds}s</span>
          )}
          {replyModel !== null && replyModel !== '' && (
            <span data-testid="message-model" title="本轮回答实际使用的模型">
              模型 {replyModel}
            </span>
          )}
          {turn.toolCount > 0 && <span>{turn.toolCount} 个工具</span>}
          {conclusion !== '' && (
            <Button
              variant="ghost"
              size="sm"
              className={styles.metaButton}
              aria-label="复制 AI 消息"
              onClick={() => props.onCopyText(conclusion)}
            >
              <Copy />
              复制
            </Button>
          )}
          {isRegenerateTarget && (
            <Button
              variant="ghost"
              size="sm"
              className={styles.metaButton}
              aria-label="重新生成"
              onClick={props.onRegenerate}
            >
              <RefreshCw />
              重新生成
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
