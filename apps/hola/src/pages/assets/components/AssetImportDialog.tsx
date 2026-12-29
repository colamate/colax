/**
 * @name AssetImportDialog.tsx
 * @description Skill / MCP 导入弹窗：手工粘贴或 URL 导入，展示解析预览与客户端校验错误。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useMemo, useState, type FormEvent, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Checkbox } from '@widget/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Textarea } from '@widget/ui/textarea'
import type { AssetCapabilities, AssetImportSource } from '@widget/api/interface/assets'
import { describe } from '@widget/lib/describe-error'
import styles from '@pages/assets/components/AssetImportDialog.module.css'

type ImportKind = 'skill' | 'mcp'
type ImportMode = 'inline' | 'url'

interface PreviewInfo {
  readonly title: string
  readonly detail: string
}

function buildPreview(kind: ImportKind, mode: ImportMode, text: string): PreviewInfo | null {
  if (mode === 'url') return null
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (kind === 'skill' && !trimmed.startsWith('{')) {
    const name = trimmed.match(/^---[\s\S]*?^name:\s*"?([^"\n]+)"?\s*$/m)?.[1]
    const description = trimmed.match(/^description:\s*"?([^"\n]+)"?\s*$/m)?.[1]
    if (name !== undefined) {
      return { title: `Skill：${name}`, detail: description ?? '指令型 Skill' }
    }
    return { title: 'SKILL.md 文本', detail: '等待服务端校验 frontmatter' }
  }
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    if (kind === 'skill') {
      return {
        title: `Skill：${String(parsed.name ?? '未命名')}`,
        detail: String(parsed.description ?? ''),
      }
    }
    const serverName = parsed.serverName ?? Object.keys((parsed.mcpServers as object) ?? {})[0]
    const transport = parsed.transport ?? 'stdio'
    return {
      title: `MCP：${String(serverName ?? '未命名')}`,
      detail: `transport=${String(transport)}`,
    }
  } catch {
    return { title: 'JSON 格式错误', detail: '请检查粘贴的 JSON 内容' }
  }
}

/**
 * Skill / MCP 导入弹窗：手工粘贴或 URL 导入。
 * 输入非法 JSON 或接口失败时就地展示错误，不关闭弹窗以保留输入。
 */
export function AssetImportDialog(props: {
  readonly kind: ImportKind
  readonly initialText?: string
  readonly capabilities: AssetCapabilities | null
  readonly onClose: () => void
  readonly onSubmit: (input: {
    readonly source: AssetImportSource
    readonly enabled: boolean
  }) => Promise<void>
}): ReactElement {
  const { kind, capabilities } = props
  const [mode, setMode] = useState<ImportMode>('inline')
  const [text, setText] = useState(props.initialText ?? '')
  const [url, setUrl] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const preview = useMemo(() => buildPreview(kind, mode, text), [kind, mode, text])
  const cloud = capabilities?.surface === 'cloud'

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setError(null)
    let source: AssetImportSource
    if (mode === 'url') {
      if (url.trim() === '') {
        setError('请输入导入地址')
        return
      }
      source = { kind: 'url', url: url.trim() }
    } else {
      const trimmed = text.trim()
      if (trimmed === '') {
        setError(kind === 'skill' ? '请粘贴 SKILL.md 或 manifest JSON' : '请粘贴 MCP manifest JSON')
        return
      }
      if (kind === 'skill' && !trimmed.startsWith('{')) {
        source = { kind: 'inline', content: trimmed }
      } else {
        try {
          const parsed: unknown = JSON.parse(trimmed)
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            setError('JSON 必须是对象')
            return
          }
          if (kind === 'skill') {
            source = { kind: 'inline', manifest: parsed }
          } else {
            const record = parsed as Record<string, unknown>
            if (record.transport === 'stdio' && cloud) {
              setError('云端不支持 stdio MCP，请在桌面本地模式使用')
              return
            }
            source = { kind: 'inline', manifest: parsed }
          }
        } catch {
          setError('JSON 格式不正确')
          return
        }
      }
    }
    setSubmitting(true)
    try {
      await props.onSubmit({ source, enabled })
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) props.onClose()
      }}
    >
      <DialogContent className={styles.content} data-testid="asset-import-dialog">
        <DialogHeader>
          <DialogTitle>{kind === 'skill' ? '导入 Skill' : '导入 MCP'}</DialogTitle>
          <DialogDescription>
            {kind === 'skill'
              ? '支持粘贴 SKILL.md / manifest JSON，或从 URL 拉取；安装完成后下一会话生效。'
              : '支持粘贴 MCP manifest JSON（或 mcpServers 单条配置），或从 URL 拉取。'}
            {cloud && ' 当前为云端模式：仅支持指令型 Skills 与 Streamable HTTP MCP。'}
          </DialogDescription>
        </DialogHeader>
        <form className={styles.form} noValidate onSubmit={(event) => void submit(event)}>
          <div className={styles.modes} role="group" aria-label="导入方式">
            <Button
              type="button"
              size="sm"
              variant={mode === 'inline' ? 'default' : 'outline'}
              aria-pressed={mode === 'inline'}
              onClick={() => setMode('inline')}
            >
              手工粘贴
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'url' ? 'default' : 'outline'}
              aria-pressed={mode === 'url'}
              onClick={() => setMode('url')}
            >
              从 URL 导入
            </Button>
          </div>
          {mode === 'inline' ? (
            <div className={styles.field}>
              <Label htmlFor="asset-import-text">
                {kind === 'skill' ? 'SKILL.md 或 manifest JSON' : 'MCP manifest JSON'}
              </Label>
              <Textarea
                id="asset-import-text"
                rows={10}
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                  setError(null)
                }}
                className={styles.mono}
                placeholder={
                  kind === 'skill'
                    ? '---\nname: code-review\ndescription: 评审代码\n---\n\n按团队规范评审。'
                    : '{\n  "serverName": "github",\n  "transport": "streamable-http",\n  "url": "https://mcp.example.com/mcp"\n}'
                }
              />
            </div>
          ) : (
            <div className={styles.field}>
              <Label htmlFor="asset-import-url">导入地址</Label>
              <Input
                id="asset-import-url"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value)
                  setError(null)
                }}
                placeholder="https://..."
                maxLength={2048}
              />
            </div>
          )}
          {preview !== null && (
            <div className={styles.preview} data-testid="asset-import-preview">
              <div className={styles.previewTitle}>{preview.title}</div>
              {preview.detail !== '' && (
                <div className={styles.previewDetail}>{preview.detail}</div>
              )}
            </div>
          )}
          {kind === 'mcp' && cloud && (
            <div className={styles.hint} role="note">
              云端仅支持 Streamable HTTP MCP；stdio 服务请在桌面本地模式安装。
            </div>
          )}
          <label className={styles.checkRow}>
            <Checkbox
              checked={enabled}
              onCheckedChange={(checked) => setEnabled(checked === true)}
            />
            安装后立即启用
          </label>
          {error !== null && (
            <div className={styles.error} role="alert">
              {error}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose} disabled={submitting}>
              取消
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? '导入中…' : '导入'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
