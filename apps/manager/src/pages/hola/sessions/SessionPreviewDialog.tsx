/**
 * @name SessionPreviewDialog.tsx
 * @description 会话预览弹窗：按时间顺序展示会话的用户与助手消息。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { api } from '@widget/api/api'
import type { SessionPreviewResponse } from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import { cx } from '@widget/lib/cx'
import styles from '@pages/hola/hola.module.css'

/** 会话预览弹窗：按时间顺序展示会话的用户与助手消息。 */
export function SessionPreviewDialog(props: {
  token: string
  sessionId: string | null
  onOpenChange: (open: boolean) => void
}): ReactElement {
  const [preview, setPreview] = useState<SessionPreviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.sessionId === null) {
      setPreview(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    api
      .previewSession(props.token, props.sessionId)
      .then((result) => {
        if (cancelled) return
        setPreview(result)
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
        className={`wgt-SessionPreviewDialog ${styles.previewDialog}`}
        data-testid="manager-session-preview"
      >
        <DialogHeader>
          <DialogTitle>会话预览</DialogTitle>
          <DialogDescription>
            {preview === null ? '加载对话内容…' : preview.title}
          </DialogDescription>
        </DialogHeader>
        {error !== null && <Alert variant="destructive">{error}</Alert>}
        {loading && preview === null ? (
          <p className={styles.empty}>加载中…</p>
        ) : preview !== null && preview.messages.length === 0 ? (
          <p className={styles.empty}>该会话暂无用户或助手消息</p>
        ) : preview !== null ? (
          <div className={styles.previewList}>
            {preview.messages.map((message) => (
              <div
                key={message.id}
                className={cx(
                  styles.previewMessage,
                  message.role === 'user' ? styles.previewUser : styles.previewAssistant,
                )}
                data-testid="preview-message"
              >
                <div className={styles.previewMeta}>
                  <span>{message.role === 'user' ? '用户' : '助手'}</span>
                  {message.model !== null && <span>{message.model}</span>}
                  <span>{formatDate(message.createdAt)}</span>
                </div>
                <div className={styles.previewBubble}>{message.text}</div>
              </div>
            ))}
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
