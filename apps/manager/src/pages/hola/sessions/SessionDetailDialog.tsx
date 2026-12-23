/**
 * @name SessionDetailDialog.tsx
 * @description 会话详情弹窗：展示会话归属、模型、目录与事件/消息计数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Button } from '@widget/ui/button'
import { api } from '@widget/api/api'
import type { AdminSessionDetail } from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import styles from '@pages/hola/hola.module.css'

/** 会话详情弹窗：展示会话归属、模型、目录与事件/消息计数。 */
export function SessionDetailDialog(props: {
  token: string
  sessionId: string | null
  onOpenChange: (open: boolean) => void
}): ReactElement {
  const [detail, setDetail] = useState<AdminSessionDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.sessionId === null) {
      setDetail(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    api
      .getSession(props.token, props.sessionId)
      .then((result) => {
        if (cancelled) return
        setDetail(result)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, props.sessionId])

  return (
    <Dialog open={props.sessionId !== null} onOpenChange={props.onOpenChange}>
      <DialogContent
        className={`wgt-SessionDetailDialog ${styles.dialogContent}`}
        data-testid="manager-session-detail"
      >
        <DialogHeader>
          <DialogTitle>会话详情</DialogTitle>
          <DialogDescription>查看跨用户会话的归属信息与运行统计。</DialogDescription>
        </DialogHeader>
        {error !== null && <Alert variant="destructive">{error}</Alert>}
        {loading && detail === null ? (
          <p className={styles.empty}>加载中…</p>
        ) : detail !== null ? (
          <div className={styles.detailGrid}>
            <Detail label="标题" value={detail.title} />
            <Detail label="会话 ID" value={detail.id} mono />
            <Detail label="状态">
              <Badge variant={detail.status === 'active' ? 'success' : 'secondary'}>
                {detail.status === 'active' ? '进行中' : '已归档'}
              </Badge>
            </Detail>
            <Detail label="用户" value={`${detail.ownerName} · ${detail.ownerEmail}`} />
            <Detail label="运营商" value={detail.operatorName ?? '未归属运营商'} />
            <Detail label="模型" value={detail.model ?? '跟随默认模型'} mono />
            <Detail label="供应商类型" value={detail.providerKind ?? '—'} />
            <Detail label="工作目录" value={detail.workspaceDir ?? '—'} mono />
            <Detail label="消息数" value={String(detail.messageCount)} />
            <Detail label="事件总数" value={String(detail.eventCount)} />
            <Detail label="附件索引" value={String(detail.attachmentCount)} />
            <Detail label="上传文件" value={String(detail.fileCount)} />
            <Detail label="创建时间" value={formatDate(detail.createdAt)} />
            <Detail label="更新时间" value={formatDate(detail.updatedAt)} />
            <Detail
              label="最后消息时间"
              value={detail.lastMessageAt === null ? '—' : formatDate(detail.lastMessageAt)}
            />
          </div>
        ) : null}
        <DialogFooter className={styles.footer}>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Detail(props: {
  label: string
  value?: string
  mono?: boolean
  children?: ReactElement
}): ReactElement {
  return (
    <div className={styles.detailItem}>
      <span className={styles.detailLabel}>{props.label}</span>
      {props.children ?? (
        <span className={`${styles.detailValue} ${props.mono === true ? styles.mono : ''}`}>
          {props.value}
        </span>
      )}
    </div>
  )
}
