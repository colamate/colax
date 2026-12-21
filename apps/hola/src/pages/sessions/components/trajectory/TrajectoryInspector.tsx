/**
 * @name TrajectoryInspector.tsx
 * @description 轨迹详情：查看单条记录的内容、参数、结果与计时。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, Copy, X } from 'lucide-react'
import { useState, type ReactElement, type ReactNode } from 'react'

import { Button } from '@widget/ui/button'
import { Markdown } from '@widget/ui/markdown'
import { cx } from '@widget/lib/cx'
import { copyText } from '@widget/lib/clipboard'
import { prettyJson } from '@widget/lib/format'
import {
  formatTrajectoryClock,
  formatTrajectoryDuration,
  type TrajectoryKind,
  type TrajectoryRecord,
} from '@pages/sessions/lib/trajectory'
import styles from '@pages/sessions/components/trajectory/TrajectoryInspector.module.css'

type InspectorTab = 'overview' | 'input' | 'output' | 'timing'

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

const STATUS_LABEL = {
  running: '运行中',
  done: '已完成',
  error: '失败',
} as const

function CopyButton(props: { text: string; label: string }): ReactElement {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="ghost"
      size="sm"
      className={styles.copy}
      onClick={() => {
        void copyText(props.text)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1200)
      }}
    >
      {copied ? <Check /> : <Copy />}
      {props.label}
    </Button>
  )
}

function Section(props: { title: string; children: ReactNode }): ReactElement {
  return (
    <section className={styles.section}>
      <div className={styles.sectionTitle}>{props.title}</div>
      {props.children}
    </section>
  )
}

/**
 * 轨迹详情：查看单条记录的内容、参数、结果与计时。
 *
 * @param props.record 选中的记录
 * @param props.onClose 关闭详情
 * @returns 详情面板
 */
export function TrajectoryInspector(props: {
  record: TrajectoryRecord
  onClose: () => void
}): ReactElement {
  const { record } = props
  const tool = record.tool
  const [tab, setTab] = useState<InspectorTab>('overview')
  const tabs: Array<{ key: InspectorTab; label: string }> =
    tool === undefined
      ? [
          { key: 'overview', label: '概述' },
          { key: 'timing', label: '计时' },
        ]
      : [
          { key: 'overview', label: '概述' },
          { key: 'input', label: '参数' },
          { key: 'output', label: '结果' },
          { key: 'timing', label: '计时' },
        ]
  const status = tool?.status ?? (record.isError ? 'error' : 'done')
  const roundLabel = record.turn === 0 ? '会话开始' : `第 ${record.turn} 轮`
  const stepLabel = record.step > 0 ? ` · 第 ${record.step} 步` : ''
  const copyTextValue =
    tab === 'output'
      ? (tool?.output ?? '')
      : tab === 'input'
        ? (tool?.arguments ?? '')
        : record.detail

  return (
    <aside className={`wgt-TrajectoryInspector ${styles.root}`} aria-label="轨迹详情">
      <header className={styles.head}>
        <span className={cx(styles.kind, KIND_CLASS[record.kind])}>{KIND_LABEL[record.kind]}</span>
        <span className={styles.crumb}>
          {roundLabel}
          {stepLabel}
        </span>
        <span className={styles.spacer} />
        {record.durationMs !== null && (
          <span className={styles.duration}>{formatTrajectoryDuration(record.durationMs)}</span>
        )}
        <Button variant="ghost" size="iconSm" aria-label="关闭详情" onClick={props.onClose}>
          <X />
        </Button>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="详情分区">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={cx(styles.tab, tab === item.key && styles.tabActive)}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.body}>
        {tab === 'overview' && (
          <>
            <div className={styles.meta}>
              <span className={styles.metaLabel}>状态</span>
              <span
                className={cx(
                  styles.metaValue,
                  status === 'error' && styles.metaError,
                  status === 'running' && styles.metaRunning,
                )}
              >
                {STATUS_LABEL[status]}
              </span>
              <span className={styles.metaLabel}>轮次</span>
              <span className={styles.metaValue}>{roundLabel}</span>
              <span className={styles.metaLabel}>步骤</span>
              <span className={styles.metaValue}>
                {record.step > 0 ? `第 ${record.step} 步` : '—'}
              </span>
              <span className={styles.metaLabel}>序号</span>
              <span className={styles.metaValue}>#{record.seq}</span>
            </div>

            {tool === undefined ? (
              <Section title="内容">
                {record.kind === 'reasoning' || record.kind === 'stop' ? (
                  <pre className={styles.pre}>{record.detail}</pre>
                ) : (
                  <Markdown className={styles.markdown}>{record.detail}</Markdown>
                )}
              </Section>
            ) : (
              <>
                <Section title="参数">
                  <pre className={styles.pre}>{prettyJson(tool.arguments) || '（无参数）'}</pre>
                </Section>
                <Section title="结果">
                  <pre className={cx(styles.pre, tool.isError && styles.preError)}>
                    {tool.output === null || tool.output === ''
                      ? tool.status === 'running'
                        ? '运行中…'
                        : '（无输出）'
                      : tool.output}
                  </pre>
                </Section>
              </>
            )}
          </>
        )}

        {tab === 'input' && tool !== undefined && (
          <Section title="参数">
            <div className={styles.sectionActions}>
              <CopyButton text={tool.arguments} label="复制参数" />
            </div>
            <pre className={styles.pre}>{prettyJson(tool.arguments) || '（无参数）'}</pre>
          </Section>
        )}

        {tab === 'output' && tool !== undefined && (
          <Section title="结果">
            {tool.output !== null && tool.output !== '' && (
              <div className={styles.sectionActions}>
                <CopyButton text={tool.output} label="复制结果" />
              </div>
            )}
            <pre className={cx(styles.pre, tool.isError && styles.preError)}>
              {tool.output === null || tool.output === '' ? '（无输出）' : tool.output}
            </pre>
          </Section>
        )}

        {tab === 'timing' && (
          <div className={styles.timing}>
            <div className={styles.timingRow}>
              <span>开始时间</span>
              <span>{formatTrajectoryClock(record.startedAt)}</span>
            </div>
            <div className={styles.timingRow}>
              <span>结束时间</span>
              <span>{formatTrajectoryClock(record.endedAt)}</span>
            </div>
            <div className={styles.timingRow}>
              <span>时长</span>
              <span>{formatTrajectoryDuration(record.durationMs)}</span>
            </div>
          </div>
        )}
      </div>

      <footer className={styles.footer}>
        <CopyButton text={copyTextValue} label="复制当前内容" />
      </footer>
    </aside>
  )
}
