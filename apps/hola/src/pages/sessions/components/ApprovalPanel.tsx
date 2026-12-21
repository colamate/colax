/**
 * @name ApprovalPanel.tsx
 * @description 审批接管卡：显示待审批工具、原因与参数，提交允许/拒绝决定。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import type { ApprovalDecision, ApprovalRequestInfo } from '@widget/api/interface/sessions'
import { describe } from '@widget/lib/describe-error'
import { formatApprovalInput } from '@pages/sessions/lib/approval'
import styles from '@pages/sessions/components/ApprovalPanel.module.css'

/**
 * 审批接管卡：显示待审批工具、原因与参数，提交允许/拒绝决定。
 * 替换输入区展示，决定提交期间禁用按钮并就地显示错误。
 */
export function ApprovalPanel(props: {
  approval: ApprovalRequestInfo
  pendingCount: number
  onDecide: (approvalId: string, decision: ApprovalDecision) => Promise<void>
}): ReactElement {
  const [busy, setBusy] = useState<ApprovalDecision | null>(null)
  const [error, setError] = useState<string | null>(null)
  const formattedInput = formatApprovalInput(props.approval.input)

  const decide = async (decision: ApprovalDecision): Promise<void> => {
    setBusy(decision)
    setError(null)
    try {
      await props.onDecide(props.approval.id, decision)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section
      className={`wgt-ApprovalPanel ${styles.panel}`}
      data-testid="approval-panel"
      aria-label="工具调用审批"
    >
      <div className={styles.header}>
        <span className={styles.icon} aria-hidden="true">
          <ShieldAlert />
        </span>
        <div className={styles.heading}>
          <div className={styles.title}>需要审批：{props.approval.toolName}</div>
          <div className={styles.subtitle}>
            {props.approval.reason ?? '该工具调用需要你的确认后才会继续执行'}
          </div>
        </div>
        <Badge variant="outline">
          {props.pendingCount > 1 ? `还有 ${props.pendingCount - 1} 个待审批` : '等待决定'}
        </Badge>
      </div>
      {formattedInput !== null && (
        <pre className={styles.input} data-testid="approval-input">
          {formattedInput}
        </pre>
      )}
      {error !== null && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}
      <div className={styles.actions}>
        <span className={styles.hint}>超时未处理将自动拒绝</span>
        <Button
          variant="outline"
          size="sm"
          data-testid="approval-reject"
          disabled={busy !== null}
          onClick={() => void decide('rejected')}
        >
          <X />
          拒绝
        </Button>
        <Button
          size="sm"
          data-testid="approval-approve"
          disabled={busy !== null}
          onClick={() => void decide('approved')}
        >
          <ShieldCheck />
          允许
        </Button>
      </div>
    </section>
  )
}
