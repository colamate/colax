/**
 * @name DeliverablesCard.tsx
 * @description 交付物卡片：展示本轮变更文件（增删行数）与显式交付文件；
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { FileText } from 'lucide-react'
import type { ReactElement } from 'react'

import type { ChatNotice, DeliverableFile } from '@widget/api/interface/sessions'
import styles from '@pages/sessions/components/DeliverablesCard.module.css'

function FileRows(props: {
  files: readonly { readonly path: string; readonly added?: number; readonly removed?: number }[]
  testId: string
  showCounts: boolean
  onOpenFile?: (path: string, line: number | null) => void
}): ReactElement {
  return (
    <>
      {props.files.map((file) => (
        <button
          key={`${props.testId}-${file.path}`}
          type="button"
          className={styles.row}
          data-testid={props.testId}
          onClick={() => props.onOpenFile?.(file.path, 1)}
        >
          <FileText />
          <span className={styles.path}>{file.path}</span>
          {props.showCounts && (
            <span className={styles.counts}>
              <span className={styles.added}>+{file.added ?? 0}</span>
              <span className={styles.removed}>-{file.removed ?? 0}</span>
            </span>
          )}
        </button>
      ))}
    </>
  )
}

/**
 * 交付物卡片：展示本轮变更文件（增删行数）与显式交付文件；
 * 点击任意条目在右侧栏打开对应文件审阅。
 */
export function DeliverablesCard(props: {
  notice: ChatNotice
  onOpenFile?: (path: string, line: number | null) => void
}): ReactElement {
  const files = props.notice.files ?? []
  const delivered = props.notice.delivered ?? []
  return (
    <section className={styles.card} data-testid="deliverables-card" aria-label="交付物">
      {files.length > 0 && (
        <div className={styles.group}>
          <div className={styles.title}>变更文件 · {files.length}</div>
          <FileRows
            files={files}
            testId="deliverable-file"
            showCounts
            onOpenFile={props.onOpenFile}
          />
        </div>
      )}
      {delivered.length > 0 && (
        <div className={styles.group}>
          <div className={styles.title}>交付文件 · {delivered.length}</div>
          <FileRows
            files={delivered}
            testId="delivered-file"
            showCounts={false}
            onOpenFile={props.onOpenFile}
          />
        </div>
      )}
    </section>
  )
}
