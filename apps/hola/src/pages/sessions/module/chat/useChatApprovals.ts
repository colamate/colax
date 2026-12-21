/**
 * @name useChatApprovals.ts
 * @description 会话审批域：接收 SSE 审批帧、在刷新/后台运行时恢复未决审批，并提交用户决定。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type {
  ApprovalDecision,
  ApprovalRequestInfo,
  ChatFrame,
} from '../../../../widgets/api/interface/sessions'

/**
 * 会话审批域：接收 SSE 审批帧、在刷新/后台运行时恢复未决审批，并提交用户决定。
 *
 * @param selectedId 当前会话 id
 * @param running 会话是否运行中；运行中每 2 秒拉取一次未决审批，SSE 断开也能恢复
 */
export function useChatApprovals(
  selectedId: string | null,
  running: boolean,
): {
  approvals: readonly ApprovalRequestInfo[]
  handleFrame: (frame: ChatFrame) => void
  decideApproval: (approvalId: string, decision: ApprovalDecision) => Promise<void>
} {
  const [approvals, setApprovals] = useState<ApprovalRequestInfo[]>([])

  useEffect(() => {
    setApprovals([])
    if (selectedId === null) return undefined
    let active = true
    const load = (): void => {
      api
        .listPendingApprovals(selectedId)
        .then((result) => {
          if (active) setApprovals(result.approvals)
        })
        .catch(() => undefined)
    }
    load()
    if (!running) {
      return () => {
        active = false
      }
    }
    const timer = window.setInterval(load, 2000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [selectedId, running])

  const handleFrame = useCallback((frame: ChatFrame): void => {
    if (frame.type === 'approval-requested') {
      setApprovals((current) =>
        current.some((item) => item.id === frame.approval.id)
          ? current
          : [...current, frame.approval],
      )
    } else if (frame.type === 'approval-resolved') {
      setApprovals((current) => current.filter((item) => item.id !== frame.approvalId))
    }
  }, [])

  const decideApproval = useCallback(
    async (approvalId: string, decision: ApprovalDecision): Promise<void> => {
      if (selectedId === null) throw new Error('会话尚未选择')
      await api.decideApproval(selectedId, approvalId, decision)
      setApprovals((current) => current.filter((item) => item.id !== approvalId))
    },
    [selectedId],
  )

  return { approvals, handleFrame, decideApproval }
}
