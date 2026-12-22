/**
 * @name ProcessGroupView.tsx
 * @description 过程组：组头汇总做了什么（类别 + 进行中工具摘要），组内逐行展开。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ReactElement } from 'react'

import { toolSummary, type ProcessGroup, type ProcessRow } from '@widget/lib/chat-turns'
import { cx } from '@widget/lib/cx'
import { CategoryIcon } from '@pages/sessions/components/ChatMessageIcons'
import styles from '@pages/sessions/components/ProcessRows.module.css'
import { ProcessRowView } from '@pages/sessions/components/ProcessRowView'

/**
 * 过程组：组头汇总做了什么（类别 + 进行中工具摘要），组内逐行展开。
 * 展开态由父组件按组 key 持有，本组件无内部状态。
 */
export function ProcessGroupView(props: {
  group: ProcessGroup
  open: boolean
  rowOpen: (key: string) => boolean
  onToggle: () => void
  onToggleRow: (row: ProcessRow) => void
  onOpenFile?: (path: string, line: number | null) => void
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
    <div className={`wgt-ProcessGroupView ${styles.group}`}>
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
      <div
        className={cx(styles.groupReveal, props.open && styles.groupRevealOpen)}
        aria-hidden={!props.open}
      >
        <div className={styles.groupRevealInner}>
          <div className={styles.groupBody}>
            {props.group.rows.map((row) => (
              <ProcessRowView
                key={row.key}
                row={row}
                open={props.rowOpen(row.key)}
                onToggle={() => props.onToggleRow(row)}
                onOpenFile={props.onOpenFile}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
