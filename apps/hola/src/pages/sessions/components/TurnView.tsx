/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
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
import { turnText, type AssistantTurn, type ProcessRow } from '../../../widgets/lib/chat-turns'
import { formatDurationMs, timeLabel } from '../../../widgets/lib/format'
import type { ChatMessage } from '../../../widgets/api/interface/sessions'
import styles from './MessageThread.module.css'
import { ProcessGroupView } from './ProcessGroupView'

function turnDuration(turn: AssistantTurn, now: number): string | null {
  if (turn.completed) return turn.durationMs === null ? null : formatDurationMs(turn.durationMs)
  const started = Date.parse(turn.startedAt)
  if (!Number.isFinite(started)) return null
  return formatDurationMs(Math.max(0, now - started))
}

/**
 * 一轮助手回复：过程控制头、过程组、阶段回复与操作页脚。
 * 过程组默认收起（进行中除外）、回复始终可见，工具与思考可逐行展开。
 */
export function TurnView(props: {
  turn: AssistantTurn
  now: number
  lastAssistantTextId: ChatMessage['id'] | null
  streaming: boolean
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
  const turnOpen = turnOverride ?? !turn.completed
  const duration = turnDuration(turn, now)
  const conclusion = turnText(turn)
  const hasReply = turn.parts.some((part) => part.kind === 'reply')
  const completionSeconds =
    turn.completed &&
    turn.user !== null &&
    hasReply &&
    turn.durationMs !== null &&
    Number.isFinite(turn.durationMs)
      ? (Math.max(0, turn.durationMs) / 1000).toFixed(1)
      : null

  return (
    <div className={styles.turn}>
      {hasProcess && (
        <div className={styles.turnHead}>
          <button
            type="button"
            className={styles.turnToggle}
            aria-expanded={turnOpen}
            onClick={() => setTurnOverride(!turnOpen)}
          >
            <span className={cx(styles.turnState, !turn.completed && styles.turnStateLive)}>
              {turn.completed ? (
                turn.stopped !== null ? (
                  <Square />
                ) : (
                  <CircleCheck />
                )
              ) : (
                <Loader2 className={styles.spinning} />
              )}
            </span>
            <span>
              {turn.completed ? (turn.stopped !== null ? '已停止' : '已完成') : '正在生成'}
              {duration !== null && `，用时 ${duration}`}
            </span>
            <span className={styles.turnChevron}>
              {turnOpen ? <ChevronDown /> : <ChevronRight />}
            </span>
          </button>
          <span className={styles.turnRule} />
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

      <div className={styles.turnMeta}>
        <span>{timeLabel(turn.endedAt)}</span>
        {completionSeconds !== null && (
          <span data-testid="message-duration">完成 · {completionSeconds}s</span>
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
        {turn.lastReplyId !== null &&
          turn.lastReplyId === props.lastAssistantTextId &&
          !props.streaming && (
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
    </div>
  )
}
