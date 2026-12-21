/**
 * @name TrajectoryLedger.tsx
 * @description 轨迹账本：按轮次分组的记录表，可折叠轮次与工具调用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ChevronDown, ChevronRight, Wrench } from 'lucide-react'
import type { ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import type {
  TrajectoryKind,
  TrajectoryRecord,
  TrajectoryTurn,
} from '@pages/sessions/lib/trajectory'
import styles from '@pages/sessions/components/trajectory/TrajectoryLedger.module.css'

const KIND_LABEL: Record<TrajectoryKind, string | undefined> = {
  user: '用户',
  reasoning: '思考',
  assistant: '助手',
  tool: '工具',
  stop: '停止',
}

const KIND_CLASS: Record<TrajectoryKind, string | undefined> = {
  user: styles.kindUser,
  reasoning: styles.kindReasoning,
  assistant: styles.kindAssistant,
  tool: styles.kindTool,
  stop: styles.kindStop,
}

function preview(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function RecordRow(props: {
  record: TrajectoryRecord
  selected: boolean
  onSelect: (id: string) => void
}): ReactElement {
  const { record } = props
  const tool = record.tool
  return (
    <button
      type="button"
      className={cx(styles.row, props.selected && styles.rowSelected)}
      aria-current={props.selected ? 'true' : undefined}
      onClick={() => props.onSelect(record.id)}
    >
      <span className={styles.dot} data-kind={record.kind} />
      <span className={cx(styles.kind, KIND_CLASS[record.kind])}>{KIND_LABEL[record.kind]}</span>
      {record.kind === 'tool' && tool !== undefined ? (
        <span className={styles.toolLine}>
          <span className={styles.toolName}>{tool.name}</span>
          <span className={styles.toolArgs}>{preview(tool.arguments)}</span>
          {tool.status !== 'running' && (
            <>
              <span className={styles.arrow}>→</span>
              <span className={cx(styles.toolResult, tool.isError && styles.toolResultError)}>
                {tool.output === null || tool.output === ''
                  ? tool.isError
                    ? '调用失败'
                    : '（无输出）'
                  : preview(tool.output)}
              </span>
            </>
          )}
          {tool.status === 'running' && <span className={styles.running}>运行中</span>}
        </span>
      ) : (
        <span className={cx(styles.text, record.isError && styles.textError)}>
          {record.text || '（空）'}
        </span>
      )}
    </button>
  )
}

/**
 * 轨迹账本：按轮次分组的记录表，可折叠轮次与工具调用。
 *
 * @param props.turns 已按搜索过滤的轮次
 * @param props.collapsedTurns 已折叠的轮次集合
 * @param props.toolsCollapsed 是否折叠工具调用
 * @param props.forceExpanded 搜索时强制展开
 * @param props.selectedId 当前选中的记录
 * @param props.onSelect 选中记录
 * @param props.onToggleTurn 折叠或展开单轮
 * @param props.onExpandTools 展开工具调用
 * @returns 轨迹账本
 */
export function TrajectoryLedger(props: {
  turns: readonly TrajectoryTurn[]
  collapsedTurns: ReadonlySet<number>
  toolsCollapsed: boolean
  forceExpanded: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onToggleTurn: (turn: number) => void
  onExpandTools: () => void
}): ReactElement {
  return (
    <div className={`wgt-TrajectoryLedger ${styles.ledger}`}>
      {props.turns.map((turn) => {
        const collapsed = !props.forceExpanded && props.collapsedTurns.has(turn.turn)
        const user = turn.records.find((record) => record.kind === 'user') ?? null
        const rest = turn.records.filter((record) => record.kind !== 'user')
        const tools = rest.filter((record) => record.kind === 'tool')
        const visible = props.toolsCollapsed
          ? rest.filter((record) => record.kind !== 'tool')
          : rest
        const label = turn.turn === 0 ? '开始' : `第 ${turn.turn} 轮`
        return (
          <section key={`${turn.turn}-${turn.title}`} className={styles.turn}>
            <div className={styles.rail}>
              <button
                type="button"
                className={styles.turnToggle}
                aria-expanded={!collapsed}
                aria-label={collapsed ? `展开${label}` : `折叠${label}`}
                onClick={() => props.onToggleTurn(turn.turn)}
              >
                {collapsed ? <ChevronRight /> : <ChevronDown />}
              </button>
              <span className={styles.turnLabel}>{label}</span>
            </div>
            <div className={styles.turnBody}>
              {user !== null && (
                <RecordRow
                  record={user}
                  selected={user.id === props.selectedId}
                  onSelect={props.onSelect}
                />
              )}
              {!collapsed &&
                visible.map((record) => (
                  <RecordRow
                    key={record.id}
                    record={record}
                    selected={record.id === props.selectedId}
                    onSelect={props.onSelect}
                  />
                ))}
              {!collapsed && props.toolsCollapsed && tools.length > 0 && (
                <button
                  type="button"
                  className={styles.collapsedTools}
                  onClick={props.onExpandTools}
                >
                  <Wrench />
                  {tools.length} 个工具调用已折叠
                </button>
              )}
              {collapsed && (
                <span className={styles.collapsedHint}>{rest.length} 条记录已折叠</span>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
