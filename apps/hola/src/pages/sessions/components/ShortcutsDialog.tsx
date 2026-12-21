/**
 * @name ShortcutsDialog.tsx
 * @description 快捷键参考面板：支持按动作/别名/按键搜索、录制新键位、冲突提示与恢复默认。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Keyboard, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Input } from '@widget/ui/input'
import { cx } from '@widget/lib/cx'
import {
  captureShortcut,
  findShortcutConflict,
  FIXED_SHORTCUTS,
  formatShortcut,
  readShortcutOverrides,
  resetShortcutOverride,
  resolveShortcutBindings,
  SHORTCUT_ACTIONS,
  writeShortcutOverrides,
  type ShortcutActionId,
} from '@pages/sessions/lib/shortcuts'
import styles from '@pages/sessions/components/ShortcutsDialog.module.css'

/**
 * 快捷键参考面板：支持按动作/别名/按键搜索、录制新键位、冲突提示与恢复默认。
 * 固定输入动作只读，不可覆盖。
 */
export function ShortcutsDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): ReactElement {
  const [query, setQuery] = useState('')
  const [overrides, setOverrides] = useState(readShortcutOverrides)
  const [recording, setRecording] = useState<ShortcutActionId | null>(null)
  const [error, setError] = useState<string | null>(null)
  const bindings = useMemo(() => resolveShortcutBindings(overrides), [overrides])

  useEffect(() => {
    if (!props.open) {
      setRecording(null)
      setError(null)
      setQuery('')
      setOverrides(readShortcutOverrides())
    }
  }, [props.open])

  useEffect(() => {
    if (recording === null) return undefined
    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setRecording(null)
        setError(null)
        return
      }
      const captured = captureShortcut(event)
      if (captured === null) {
        setError('请按下包含 ⌘/Ctrl 或 Alt 的组合键')
        return
      }
      const conflict = findShortcutConflict(captured, recording, bindings)
      if (conflict !== null) {
        const label = SHORTCUT_ACTIONS.find((item) => item.id === conflict)?.label ?? conflict
        setError(`与「${label}」冲突，请换一个组合键`)
        return
      }
      const next = { ...overrides, [recording]: captured }
      setOverrides(next)
      writeShortcutOverrides(next)
      setRecording(null)
      setError(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording, overrides, bindings])

  const term = query.trim().toLowerCase()
  const visible = SHORTCUT_ACTIONS.filter((action) => {
    if (term === '') return true
    const keys = formatShortcut(bindings[action.id]).toLowerCase()
    return (
      action.label.toLowerCase().includes(term) ||
      action.alias.includes(term) ||
      keys.includes(term)
    )
  })

  const resetOne = (actionId: ShortcutActionId): void => {
    const next = resetShortcutOverride(overrides, actionId)
    setOverrides(next)
    writeShortcutOverrides(next)
    setError(null)
  }

  const resetAll = (): void => {
    setOverrides({})
    writeShortcutOverrides({})
    setError(null)
    setRecording(null)
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className={cx('wgt-ShortcutsDialog', styles.content)}>
        <DialogHeader>
          <DialogTitle>快捷键</DialogTitle>
          <DialogDescription>
            录制新的组合键即可覆盖默认绑定；固定输入动作保持只读。
          </DialogDescription>
        </DialogHeader>
        <div className={styles.body} data-testid="shortcuts-dialog">
          <div className={styles.toolbar}>
            <Input
              aria-label="搜索快捷键"
              placeholder="按动作、别名或按键搜索"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button
              variant="outline"
              size="sm"
              data-testid="shortcuts-reset-all"
              onClick={resetAll}
            >
              <RotateCcw />
              全部恢复默认
            </Button>
          </div>
          {error !== null && (
            <div className={styles.error} role="alert" data-testid="shortcuts-error">
              {error}
            </div>
          )}
          <div className={styles.list} role="list" aria-label="可配置快捷键">
            {visible.map((action) => (
              <div
                key={action.id}
                className={styles.row}
                role="listitem"
                data-testid="shortcut-row"
              >
                <span className={styles.label}>{action.label}</span>
                <kbd className={styles.kbd}>{formatShortcut(bindings[action.id])}</kbd>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid={`shortcut-record-${action.id}`}
                  disabled={recording !== null && recording !== action.id}
                  onClick={() => {
                    setRecording(recording === action.id ? null : action.id)
                    setError(null)
                  }}
                >
                  <Keyboard />
                  {recording === action.id ? '请按键…' : '录制'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`恢复默认 ${action.label}`}
                  disabled={overrides[action.id] === undefined}
                  onClick={() => resetOne(action.id)}
                >
                  恢复
                </Button>
              </div>
            ))}
          </div>
          <div className={styles.fixedTitle}>固定输入动作（只读）</div>
          <div className={styles.list} role="list" aria-label="固定快捷键">
            {FIXED_SHORTCUTS.map((item) => (
              <div
                key={item.id}
                className={styles.row}
                role="listitem"
                data-testid="fixed-shortcut-row"
              >
                <span className={styles.label}>{item.label}</span>
                <kbd className={styles.kbd}>{item.keys}</kbd>
                <span className={styles.readonly}>只读</span>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
