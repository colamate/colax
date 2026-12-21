/**
 * @name ExportDialog.tsx
 * @description 会话导出弹窗：选择 Markdown / JSON 后预览服务端导出内容，
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Spinner } from '@widget/ui/spinner'
import { cx } from '@widget/lib/cx'
import { copyText } from '@widget/lib/clipboard'
import { describe } from '@widget/lib/describe-error'
import { api } from '@widget/api/api'
import type { SessionExportFormat } from '@widget/api/interface/sessions'
import { EXPORT_FORMAT_LABELS, exportFilename, exportMimeType } from '@pages/sessions/lib/export'
import styles from '@pages/sessions/components/ExportDialog.module.css'

/**
 * 会话导出弹窗：选择 Markdown / JSON 后预览服务端导出内容，
 * 支持复制到剪贴板或下载为文件。每次打开由调用方 key 重建以重置状态。
 */
export function ExportDialog(props: {
  sessionId: string
  title: string
  initialFormat?: SessionExportFormat
  onClose: () => void
}): ReactElement {
  const [format, setFormat] = useState<SessionExportFormat>(props.initialFormat ?? 'markdown')
  const [content, setContent] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setContent(null)
    api
      .exportSession(props.sessionId, format)
      .then((blob) => blob.text())
      .then((text) => {
        if (cancelled) return
        setContent(text)
        setLoading(false)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(describe(caught))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.sessionId, format])

  const download = (): void => {
    if (content === null) return
    const blob = new Blob([content], { type: exportMimeType(format) })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFilename(props.title, format)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <DialogContent className={cx('wgt-ExportDialog', styles.content)}>
        <DialogHeader>
          <DialogTitle>导出会话</DialogTitle>
          <DialogDescription>
            {props.title} · 文件名：{exportFilename(props.title, format)}
          </DialogDescription>
        </DialogHeader>
        <div className={styles.body} data-testid="export-dialog">
          <div className={styles.formats} role="group" aria-label="导出格式">
            {(['markdown', 'json'] as const).map((value) => (
              <Button
                key={value}
                variant={format === value ? 'default' : 'outline'}
                size="sm"
                data-testid={`export-format-${value}`}
                aria-pressed={format === value}
                onClick={() => setFormat(value)}
              >
                {EXPORT_FORMAT_LABELS[value]}
              </Button>
            ))}
          </div>
          {error !== null ? (
            <div className={styles.error} role="alert">
              {error}
            </div>
          ) : loading ? (
            <div className={styles.loading} data-testid="export-loading">
              <Spinner />
              正在生成导出内容…
            </div>
          ) : (
            <pre className={styles.preview} data-testid="export-preview">
              {content ?? ''}
            </pre>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            data-testid="export-copy"
            disabled={content === null || loading}
            onClick={() => {
              if (content !== null) void copyText(content)
            }}
          >
            复制内容
          </Button>
          <Button
            data-testid="export-download"
            disabled={content === null || loading}
            onClick={download}
          >
            下载 {EXPORT_FORMAT_LABELS[format]}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
