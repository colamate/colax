/**
 * @name ProcessRowView.tsx
 * @description 过程行：思考或工具调用，点击展开详情（参数/结果/耗时）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Brain, ChevronDown, ChevronRight, Copy } from 'lucide-react'
import type { ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Markdown } from '@widget/ui/markdown'
import { cx } from '@widget/lib/cx'
import { copyText as copyToClipboard } from '@widget/lib/clipboard'
import {
  categorizeTool,
  compactText,
  reasoningPreview,
  toolDurationMs,
  toolSummary,
  type ProcessRow,
} from '@widget/lib/chat-turns'
import { formatDurationMs, prettyJson } from '@widget/lib/format'
import { CategoryIcon, STATUS_LABEL, StatusDot } from '@pages/sessions/components/ChatMessageIcons'
import styles from '@pages/sessions/components/ProcessRows.module.css'

/**
 * 过程行：思考或工具调用，点击展开详情（参数/结果/耗时）。
 * 保持挂载以保留展开态，显隐由父组件控制。
 */
export function ProcessRowView(props: {
  row: ProcessRow
  open: boolean
  onToggle: () => void
  onOpenFile?: (path: string, line: number | null) => void
}): ReactElement {
  const { row } = props
  const tool = row.message.tool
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
    <div className={cx('wgt-ProcessRowView', styles.processItem)}>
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
        {failed && <span className={styles.failedChip}>失败</span>}
        <span className={styles.processChevron}>
          {props.open ? <ChevronDown /> : <ChevronRight />}
        </span>
      </button>

      <div
        className={cx(styles.processBodyReveal, props.open && styles.processBodyRevealOpen)}
        aria-hidden={!props.open}
      >
        <div className={styles.processBodyRevealInner}>
          <div className={styles.processBody}>
            {row.kind === 'reasoning' ? (
              <Markdown className={styles.reasoningMarkdown} onOpenFile={props.onOpenFile}>
                {row.message.text}
              </Markdown>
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
        </div>
      </div>
    </div>
  )
}
