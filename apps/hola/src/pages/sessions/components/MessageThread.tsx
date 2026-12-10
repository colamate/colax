/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  Brain,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Code2,
  Copy,
  FileDiff,
  FilePenLine,
  FileText,
  Globe,
  HelpCircle,
  ListChecks,
  Loader2,
  RefreshCw,
  Search,
  Square,
  Terminal,
  Users,
  Wrench,
} from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Markdown } from '@/widgets/ui/markdown'
import { Spinner } from '@/widgets/ui/spinner'
import { cx } from '@/widgets/lib/cx'
import { formatDurationMs, prettyJson, timeLabel } from '../../../widgets/lib/format'
import { copyText as copyToClipboard } from '../../../widgets/lib/clipboard'
import {
  categorizeTool,
  compactText,
  reasoningPreview,
  toolDurationMs,
  toolSummary,
  turnText,
  type AssistantTurn,
  type ConversationItem,
  type ProcessGroup,
  type ProcessRow,
  type ToolCategory,
} from '../../../widgets/lib/chat-turns'
import type { ChatMessage } from '../../../widgets/api/interface/sessions'
import styles from './MessageThread.module.css'

const CATEGORY_ICON: Record<ToolCategory, typeof Wrench> = {
  read: FileText,
  readImage: FileText,
  search: Search,
  write: FilePenLine,
  edit: FileDiff,
  commands: Terminal,
  code: Code2,
  webSearch: Globe,
  webFetch: Globe,
  subagents: Users,
  plan: ListChecks,
  questions: HelpCircle,
  tools: Wrench,
}

const STATUS_LABEL = {
  running: '运行中',
  done: '已完成',
  error: '失败',
} as const

/** 每秒刷新一次时间，仅用于进行中轮次的已用时长。 */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return undefined
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])
  return now
}

function turnDuration(turn: AssistantTurn, now: number): string | null {
  if (turn.completed) return turn.durationMs === null ? null : formatDurationMs(turn.durationMs)
  const started = Date.parse(turn.startedAt)
  if (!Number.isFinite(started)) return null
  return formatDurationMs(Math.max(0, now - started))
}

function CategoryIcon(props: { category: ToolCategory; className?: string }): ReactElement {
  const Icon = CATEGORY_ICON[props.category]
  return <Icon className={props.className} />
}

function StatusDot(props: { status: 'running' | 'done' | 'error' }): ReactElement {
  if (props.status === 'running') return <Loader2 className={styles.spinning} />
  if (props.status === 'error') return <CircleAlert className={styles.errorIcon} />
  return <CircleCheck className={styles.doneIcon} />
}

/** 过程行：思考或工具调用，点击展开详情。 */
function ProcessRowView(props: {
  row: ProcessRow
  open: boolean
  onToggle: () => void
}): ReactElement {
  const { row } = props
  const tool = row.message.tool
  const running = tool?.status === 'running'
  const failed = tool?.status === 'error'
  const duration = formatDurationMs(toolDurationMs(row.message))
  const category = tool === undefined ? null : categorizeTool(tool.name)
  const label =
    row.kind === 'reasoning'
      ? '思考'
      : category === null || category.key === 'tools'
        ? (tool?.name ?? row.message.text)
        : category.label
  return (
    <div className={styles.processItem}>
      <button
        type="button"
        className={styles.processRow}
        aria-expanded={props.open}
        onClick={props.onToggle}
      >
        <span className={styles.processIcon}>
          {row.kind === 'reasoning' ? (
            <Brain />
          ) : (
            <CategoryIcon category={tool === undefined ? 'tools' : categorizeTool(tool.name).key} />
          )}
        </span>
        <span className={styles.processLabel}>{label}</span>
        <span className={styles.processDot}>·</span>
        <span className={styles.processSummary}>
          {row.kind === 'reasoning'
            ? reasoningPreview(row.message)
            : tool === undefined
              ? compactText(row.message.text)
              : toolSummary(tool)}
        </span>
        {running && <span className={styles.runningChip}>运行中</span>}
        {failed && <span className={styles.failedChip}>失败</span>}
        <span className={styles.processChevron}>
          {props.open ? <ChevronDown /> : <ChevronRight />}
        </span>
      </button>

      {props.open && (
        <div className={styles.processBody}>
          {row.kind === 'reasoning' ? (
            <Markdown className={styles.reasoningMarkdown}>{row.message.text}</Markdown>
          ) : tool === undefined ? (
            <pre className={styles.toolPre}>{compactText(row.message.text)}</pre>
          ) : (
            <>
              <div className={styles.toolMeta}>
                <span
                  className={cx(
                    styles.toolStatus,
                    tool.status === 'error' && styles.toolStatusError,
                  )}
                >
                  <StatusDot status={tool.status} />
                  {STATUS_LABEL[tool.status]}
                </span>
                {duration !== null && <span className={styles.toolDuration}>{duration}</span>}
                <span className={styles.toolSpacer} />
                {tool.arguments !== '' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={styles.toolAction}
                    onClick={() => copyToClipboard(tool.arguments)}
                  >
                    <Copy />
                    复制参数
                  </Button>
                )}
                {tool.output !== undefined && tool.output !== '' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={styles.toolAction}
                    onClick={() => copyToClipboard(tool.output ?? '')}
                  >
                    <Copy />
                    复制结果
                  </Button>
                )}
              </div>
              {tool.arguments !== '' && (
                <div className={styles.toolSection}>
                  <div className={styles.toolSectionTitle}>参数</div>
                  <pre className={styles.toolPre}>{prettyJson(tool.arguments)}</pre>
                </div>
              )}
              {tool.output !== undefined && (
                <div className={styles.toolSection}>
                  <div className={styles.toolSectionTitle}>结果</div>
                  <pre
                    className={cx(
                      styles.toolPre,
                      styles.toolOutput,
                      tool.isError && styles.toolPreError,
                    )}
                  >
                    {tool.output === '' ? '（无输出）' : tool.output}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** 过程组：组头汇总做了什么，组内逐行展开。 */
function ProcessGroupView(props: {
  group: ProcessGroup
  open: boolean
  rowOpen: (key: string) => boolean
  onToggle: () => void
  onToggleRow: (row: ProcessRow) => void
}): ReactElement {
  let runningRow: ProcessRow | undefined
  for (let index = props.group.rows.length - 1; index >= 0; index -= 1) {
    const row = props.group.rows[index]
    if (row?.message.tool?.status === 'running') {
      runningRow = row
      break
    }
  }
  const detail =
    runningRow?.message.tool === undefined ? undefined : toolSummary(runningRow.message.tool)
  return (
    <div className={styles.group}>
      <button
        type="button"
        className={styles.groupHead}
        aria-expanded={props.open}
        onClick={props.onToggle}
      >
        <span className={styles.groupIcon}>
          <CategoryIcon category={props.group.category.key} />
        </span>
        <span className={styles.groupTitle}>{props.group.title}</span>
        {detail !== undefined && detail !== '' && (
          <>
            <span className={styles.processDot}>·</span>
            <span className={styles.groupDetail}>{detail}</span>
          </>
        )}
        <span className={styles.groupChevron}>
          {props.open ? <ChevronDown /> : <ChevronRight />}
        </span>
      </button>
      {props.open && (
        <div className={styles.groupBody}>
          {props.group.rows.map((row) => (
            <ProcessRowView
              key={row.key}
              row={row}
              open={props.rowOpen(row.key)}
              onToggle={() => props.onToggleRow(row)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** 一轮助手回复：过程控制、过程组、阶段回复与操作页脚。 */
function TurnView(props: {
  turn: AssistantTurn
  now: number
  lastAssistantTextId: ChatMessage['id'] | null
  streaming: boolean
  onCopyText: (text: string) => void
  onRegenerate: () => void
}): ReactElement {
  const { turn } = props
  const [turnOverride, setTurnOverride] = useState<boolean | null>(null)
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>({})
  const [rowOverrides, setRowOverrides] = useState<Record<string, boolean>>({})
  const groups = turn.parts.filter(
    (part): part is Extract<(typeof turn.parts)[number], { kind: 'group' }> =>
      part.kind === 'group',
  )
  const hasProcess = groups.length > 0
  const turnOpen = turnOverride ?? !turn.completed
  const duration = turnDuration(turn, props.now)
  const conclusion = turnText(turn)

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
            onToggleRow={(row) =>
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

/**
 * 消息流：用户气泡右对齐；助手按“过程组 + 阶段回复”的真实顺序渲染，
 * 过程默认收起、回复始终可见，工具与思考可逐行展开。
 */
export function MessageThread(props: {
  conversation: ConversationItem[]
  lastAssistantTextId: ChatMessage['id'] | null
  streaming: boolean
  activity: string | null
  onCopyText: (text: string) => void
  onRegenerate: () => void
}): ReactElement {
  const now = useNow(props.streaming)
  return (
    <div className={styles.thread}>
      {props.conversation.map((entry) => {
        if (entry.kind === 'notice') {
          return (
            <div key={`notice-${entry.message.id}`} className={styles.notice}>
              <Square />
              {entry.message.text || '已停止生成'}
            </div>
          )
        }
        const turn = entry.turn
        return (
          <div key={turn.key} className={styles.turnBlock}>
            {turn.user !== null && (
              <div className={styles.userRow}>
                <div className={styles.userLine}>
                  <div className={styles.userBubble}>{turn.user.text}</div>
                </div>
                <div className={styles.userMeta}>
                  <span>{timeLabel(turn.user.createdAt)}</span>
                  <button
                    type="button"
                    className={styles.metaIcon}
                    aria-label="复制用户消息"
                    onClick={() => props.onCopyText(turn.user?.text ?? '')}
                  >
                    <Copy />
                  </button>
                </div>
              </div>
            )}
            <TurnView
              turn={turn}
              now={now}
              lastAssistantTextId={props.lastAssistantTextId}
              streaming={props.streaming}
              onCopyText={props.onCopyText}
              onRegenerate={props.onRegenerate}
            />
          </div>
        )
      })}
      {props.streaming && (
        <div className={styles.streaming}>
          <Spinner className={styles.streamingSpinner} />
          <span>{props.activity ?? '正在思考…'}</span>
        </div>
      )}
    </div>
  )
}
