/**
 * @name TurnView.tsx
 * @description 轮次头的状态文案：失败与空结果必须说清楚，不能只显示“已完成”。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  CircleAlert,
  CircleCheck,
  CirclePause,
  Copy,
  Loader2,
  Play,
  RefreshCw,
  Square,
  ThumbsDown,
  ThumbsUp,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { useState, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Markdown } from '@widget/ui/markdown'
import { cx } from '@widget/lib/cx'
import {
  isContinuableError,
  turnOutcome,
  turnText,
  type AssistantTurn,
  type ProcessRow,
  type TurnOutcome,
} from '@widget/lib/chat-turns'
import { formatDurationMs, timeLabel } from '@widget/lib/format'
import { useI18n } from '@common/i18n'
import { DeliverablesCard } from '@pages/sessions/components/DeliverablesCard'
import {
  canCollapseTurn,
  defaultGroupExpanded,
  defaultTurnExpanded,
  shouldShowProcess,
  visibleReplies,
  type ChatPresentation,
} from '@pages/sessions/lib/chat-presentation'
import { formatOutputSpeed, formatTokenCount, turnUsage } from '@pages/sessions/lib/turn-stats'
import styles from '@pages/sessions/components/ProcessRows.module.css'
import { ProcessGroupView } from '@pages/sessions/components/ProcessGroupView'

function turnDuration(turn: AssistantTurn, now: number): string | null {
  if (turn.completed) return turn.durationMs === null ? null : formatDurationMs(turn.durationMs)
  const started = Date.parse(turn.startedAt)
  if (!Number.isFinite(started)) return null
  return formatDurationMs(Math.max(0, now - started))
}

/** 轮次头的状态文案：失败与空结果必须说清楚，不能只显示“已完成”。 */
function statusLabel(outcome: TurnOutcome, paused: boolean): string {
  if (outcome === 'running') return '正在生成'
  if (outcome === 'error') return paused ? '已暂停' : '运行失败'
  if (outcome === 'stopped') return '已停止'
  if (outcome === 'empty') return '未返回正文'
  return '已完成'
}

/** 轮次头的状态图标。 */
function StatusIcon(props: { outcome: TurnOutcome; paused?: boolean }): ReactElement {
  if (props.outcome === 'running') return <Loader2 className={styles.spinning} />
  if (props.outcome === 'stopped') return <Square />
  if (props.outcome === 'reply') return <CircleCheck />
  if (props.paused === true) return <CirclePause />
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
  presentation: ChatPresentation
  onOpenFile?: (path: string, line: number | null) => void
  onCopyText: (text: string) => void
  onRegenerate: () => void
  /** 超时/中断后继续当前任务：发送一条续跑提示，复用已有上下文。 */
  onContinue?: () => void
  onFeedback?: (rating: 'like' | 'dislike', messageId: number) => void
  feedbackFor?: (messageId: number) => 'like' | 'dislike' | null
}): ReactElement {
  const { turn } = props
  const { t } = useI18n()
  const now = props.now
  const [turnOverride, setTurnOverride] = useState<boolean | null>(null)
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>({})
  const [rowOverrides, setRowOverrides] = useState<Record<string, boolean>>({})
  const groups = turn.parts.filter(
    (part): part is Extract<(typeof turn.parts)[number], { kind: 'group' }> =>
      part.kind === 'group',
  )
  const notices = turn.parts.filter(
    (part): part is Extract<(typeof turn.parts)[number], { kind: 'notice' }> =>
      part.kind === 'notice',
  )
  const hasProcess = groups.length > 0
  const rawOutcome = turnOutcome(turn)
  // 仅含语义卡片（如斜杠命令）的轮次属于已完成，不呈现“未返回正文”错误态。
  const outcome = rawOutcome === 'empty' && notices.length > 0 ? 'reply' : rawOutcome
  const replyParts = turn.parts.filter(
    (part): part is Extract<(typeof turn.parts)[number], { kind: 'reply' }> =>
      part.kind === 'reply',
  )
  const hasReply = replyParts.length > 0
  let replyModel: string | null = null
  for (const part of replyParts) {
    if (part.message.model !== undefined && part.message.model !== null) {
      replyModel = part.message.model
    }
  }
  const usage = turnUsage(turn)
  const processVisible = shouldShowProcess(turn, outcome, props.presentation)
  const defaultExpanded = defaultTurnExpanded(turn, props.presentation, props.isLast)
  // verbose 强制展开；其余档位允许用户覆盖轮次展开状态。
  const turnOpen = canCollapseTurn(props.presentation) ? (turnOverride ?? defaultExpanded) : true
  const folded = turn.completed && !turnOpen
  const shownReplies = visibleReplies(replyParts, folded, props.presentation)
  const finalReply = replyParts.at(-1) ?? null
  // 与 Harness 一致：运行中只保留尾部单一状态；过程头在轮次结束后才出现。
  const showHead =
    turn.completed && processVisible && (hasProcess || (outcome !== 'reply' && turn.user !== null))
  const duration = turnDuration(turn, now)
  const conclusion = turnText(turn)
  const groupFallback = defaultGroupExpanded(turn, outcome, props.presentation, props.isLast)
  const completionSeconds =
    turn.completed &&
    turn.user !== null &&
    hasReply &&
    turn.durationMs !== null &&
    Number.isFinite(turn.durationMs)
      ? (Math.max(0, turn.durationMs) / 1000).toFixed(1)
      : null
  const outcomeDetail = turn.error?.text ?? (props.isLast ? props.fallbackError : null)
  // 空闲超时是可继续的暂停态：中性提示 + 「继续完成」，不按红色失败渲染。
  const paused = outcome === 'error' && isContinuableError(turn.error, outcomeDetail)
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
                paused && styles.turnStatePaused,
                !paused && (outcome === 'error' || outcome === 'empty') && styles.turnStateWarn,
              )}
            >
              <StatusIcon outcome={outcome} paused={paused} />
            </span>
            <span>
              {statusLabel(outcome, paused)}
              {duration !== null && `，用时 ${duration}`}
            </span>
            {canCollapseTurn(props.presentation) && (
              <span className={styles.turnChevron}>
                {turnOpen ? <ChevronDown /> : <ChevronRight />}
              </span>
            )}
          </button>
        </div>
      )}

      {processVisible && groups.length > 0 && (
        <div
          className={cx(styles.turnCollapse, turnOpen && styles.turnCollapseOpen)}
          aria-hidden={!turnOpen}
        >
          <div className={styles.turnCollapseInner}>
            {groups.map((part) => (
              <ProcessGroupView
                key={part.group.key}
                group={part.group}
                open={groupOverrides[part.group.key] ?? groupFallback}
                rowOpen={(key) => rowOverrides[key] ?? false}
                onToggle={() =>
                  setGroupOverrides((current) => ({
                    ...current,
                    [part.group.key]: !(current[part.group.key] ?? groupFallback),
                  }))
                }
                onToggleRow={(row: ProcessRow) =>
                  setRowOverrides((current) => ({
                    ...current,
                    [row.key]: !(current[row.key] ?? false),
                  }))
                }
                onOpenFile={props.onOpenFile}
              />
            ))}
          </div>
        </div>
      )}

      {notices.map((part) => {
        const notice = part.message.notice
        if (notice === undefined) return null
        if (notice.kind === 'deliverables') {
          return (
            <DeliverablesCard
              key={`notice-${String(part.message.id)}`}
              notice={notice}
              onOpenFile={props.onOpenFile}
            />
          )
        }
        if (notice.kind === 'skill') {
          return (
            <details
              key={`notice-${String(part.message.id)}`}
              className={styles.skillCard}
              data-testid="skill-instructions"
              data-notice-kind="skill"
            >
              <summary className={styles.skillSummary}>
                <span className={styles.semanticKind}>技能</span>
                <span className={styles.semanticTitle}>{notice.title}</span>
                {notice.detail !== undefined && notice.detail !== '' && (
                  <span className={styles.semanticDetail}>{notice.detail}</span>
                )}
              </summary>
              <pre className={styles.skillInstructions}>{notice.instructions ?? ''}</pre>
            </details>
          )
        }
        return (
          <div
            key={`notice-${String(part.message.id)}`}
            className={cx(
              styles.semanticCard,
              styles[`semantic-${notice.status}`],
              styles[`semantic-kind-${notice.kind}`],
            )}
            data-testid="semantic-notice"
            data-notice-kind={notice.kind}
            data-notice-status={notice.status}
          >
            <span className={styles.semanticKind}>
              {notice.kind === 'command'
                ? '命令'
                : notice.kind === 'compaction'
                  ? '压缩'
                  : notice.kind === 'approval'
                    ? '审批'
                    : notice.kind === 'question'
                      ? '提问'
                      : '子代理'}
            </span>
            <span className={styles.semanticTitle}>{notice.title}</span>
            {notice.detail !== undefined && notice.detail !== '' && (
              <span className={styles.semanticDetail}>{notice.detail}</span>
            )}
            <span className={styles.semanticStatus}>
              {notice.status === 'running'
                ? t('notice.running')
                : notice.status === 'error'
                  ? t('notice.error')
                  : t('notice.done')}
            </span>
          </div>
        )
      })}

      {shownReplies.map((part) => (
        <div
          key={`reply-${part.message.id}`}
          className={styles.reply}
          data-message-copy={part.message.text}
        >
          <Markdown onOpenFile={props.onOpenFile}>{part.message.text}</Markdown>
        </div>
      ))}

      {turn.stopped !== null && (
        <div className={styles.stopped}>
          <Square />
          {turn.stopped.text || '已停止生成'}
        </div>
      )}

      {outcome === 'error' &&
        (paused ? (
          <div className={styles.outcomePaused} data-testid="turn-paused">
            <CirclePause />
            <span className={styles.pausedText}>
              本轮已暂停，当前进度已保留。
              {props.onContinue === undefined ? '' : '点击「继续完成」即可接着处理。'}
            </span>
            {props.onContinue !== undefined && (
              <Button size="sm" data-testid="turn-continue" onClick={props.onContinue}>
                <Play />
                继续完成
              </Button>
            )}
          </div>
        ) : (
          <div className={styles.outcomeError} data-testid="turn-error">
            <CircleAlert />
            <span>{outcomeDetail ?? '本轮运行失败，请稍后重试。'}</span>
          </div>
        ))}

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
          {usage.totalTokens > 0 && (
            <span
              data-testid="message-usage"
              title={`输入 ${String(usage.inputTokens)} · 输出 ${String(usage.outputTokens)} · 缓存读取 ${String(usage.cacheReadTokens)}`}
            >
              {t('chat.token')} {formatTokenCount(usage.totalTokens)}
            </span>
          )}
          {usage.outputSpeed !== null && (
            <span data-testid="message-speed">输出 {formatOutputSpeed(usage.outputSpeed)}</span>
          )}
          {turn.toolCount > 0 && <span>{turn.toolCount} 个工具</span>}
          {conclusion !== '' && (
            <Button
              variant="ghost"
              size="sm"
              className={styles.metaButton}
              aria-label={t('chat.copyAi')}
              onClick={() => props.onCopyText(conclusion)}
            >
              <Copy />
              {t('common.copy')}
            </Button>
          )}
          {finalReply !== null && props.onFeedback !== undefined && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className={styles.metaButton}
                aria-label="赞"
                aria-pressed={props.feedbackFor?.(finalReply.message.id) === 'like'}
                data-testid="feedback-like"
                onClick={() => props.onFeedback?.('like', finalReply.message.id)}
              >
                <ThumbsUp />赞
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={styles.metaButton}
                aria-label="踩"
                aria-pressed={props.feedbackFor?.(finalReply.message.id) === 'dislike'}
                data-testid="feedback-dislike"
                onClick={() => props.onFeedback?.('dislike', finalReply.message.id)}
              >
                <ThumbsDown />踩
              </Button>
            </>
          )}
          {isRegenerateTarget && (
            <Button
              variant="ghost"
              size="sm"
              className={styles.metaButton}
              aria-label={t('chat.regenerate')}
              onClick={props.onRegenerate}
            >
              <RefreshCw />
              {t('chat.regenerate')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
