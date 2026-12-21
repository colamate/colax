/**
 * @name AttachmentImages.tsx
 * @description 用户消息附件区：图片显示鉴权缩略图并支持灯箱放大，其他文件显示名称 chip。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { FileText, X } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import type { ChatAttachment } from '@widget/api/interface/sessions'
import { loadAttachmentImageUrl } from '@pages/sessions/module/chat/attachment-images'
import styles from '@pages/sessions/components/AttachmentImages.module.css'

function AttachmentThumb(props: {
  sessionId: string | null
  attachment: ChatAttachment
  onOpen: (url: string, name: string) => void
}): ReactElement {
  const { attachment } = props
  const [url, setUrl] = useState<string | null>(attachment.previewUrl ?? null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (attachment.previewUrl !== undefined && attachment.previewUrl !== '') {
      setUrl(attachment.previewUrl)
      return undefined
    }
    if (attachment.fileId === undefined || props.sessionId === null) {
      setFailed(true)
      return undefined
    }
    let active = true
    loadAttachmentImageUrl(props.sessionId, attachment.fileId)
      .then((next) => {
        if (active) setUrl(next)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [attachment.fileId, attachment.previewUrl, props.sessionId])

  if (url === null) {
    return (
      <span className={styles.placeholder} data-testid="message-attachment-loading">
        {failed ? '图片加载失败' : '图片加载中…'}
      </span>
    )
  }
  return (
    <button
      type="button"
      className={styles.thumb}
      data-testid="message-attachment-image"
      aria-label={`查看图片 ${attachment.name}`}
      onClick={() => props.onOpen(url, attachment.name)}
    >
      <img src={url} alt={attachment.name} loading="lazy" />
    </button>
  )
}

/**
 * 用户消息附件区：图片显示鉴权缩略图并支持灯箱放大，其他文件显示名称 chip。
 */
export function AttachmentImages(props: {
  sessionId: string | null
  attachments?: readonly ChatAttachment[]
}): ReactElement | null {
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null)
  const attachments = props.attachments ?? []

  useEffect(() => {
    if (lightbox === null) return undefined
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightbox])

  if (attachments.length === 0) return null
  return (
    <div className={styles.wrap} data-testid="message-attachments">
      {attachments.map((attachment, index) =>
        attachment.kind === 'image' &&
        (attachment.fileId !== undefined || attachment.previewUrl !== undefined) ? (
          <AttachmentThumb
            key={`${attachment.name}-${index}`}
            sessionId={props.sessionId}
            attachment={attachment}
            onOpen={(url, name) => setLightbox({ url, name })}
          />
        ) : (
          <span
            key={`${attachment.name}-${index}`}
            className={styles.fileChip}
            data-testid="message-attachment-file"
          >
            <FileText />
            {attachment.name}
          </span>
        ),
      )}
      {lightbox !== null && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`图片预览：${lightbox.name}`}
          data-testid="attachment-lightbox"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            aria-label="关闭图片预览"
            onClick={() => setLightbox(null)}
          >
            <X />
          </button>
          <img
            className={styles.lightboxImage}
            src={lightbox.url}
            alt={lightbox.name}
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </div>
  )
}
