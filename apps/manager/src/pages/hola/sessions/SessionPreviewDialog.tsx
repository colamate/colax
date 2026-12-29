/**
 * @name SessionPreviewDialog.tsx
 * @description 会话预览弹窗（Ant Design Modal）：按时间顺序展示用户与助手消息。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined } from '@ant-design/icons'
import { Alert, Button, Empty, Modal, Typography } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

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
    <Modal
      open={props.sessionId !== null}
      title={preview === null ? '会话预览' : `会话预览 · ${preview.title}`}
      width={820}
      loading={loading && preview === null}
      onCancel={() => props.onOpenChange(false)}
      footer={
        <Button
          icon={<CloseOutlined aria-hidden="true" />}
          onClick={() => props.onOpenChange(false)}
        >
          关闭
        </Button>
      }
      cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
    >
      <div data-testid="manager-session-preview">
        {error !== null && <Alert type="error" showIcon title={error} />}
        {preview !== null && preview.messages.length === 0 ? (
          <Empty description="该会话暂无用户或助手消息" />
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
                  <Typography.Text type="secondary" className={styles.previewRole}>
                    {message.role === 'user' ? '用户' : '助手'}
                  </Typography.Text>
                  {message.model !== null && (
                    <Typography.Text type="secondary" className={styles.previewModel}>
                      {message.model}
                    </Typography.Text>
                  )}
                  <Typography.Text type="secondary" className={styles.previewTime}>
                    {formatDate(message.createdAt)}
                  </Typography.Text>
                </div>
                <div className={styles.previewBubble}>{message.text}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
