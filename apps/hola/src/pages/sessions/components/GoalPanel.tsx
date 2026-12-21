/**
 * @name GoalPanel.tsx
 * @description Goal 目标面板：展示持久化目标与激活状态，支持编辑、暂停、恢复与清除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Flag, Pencil, Play, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Input } from '@widget/ui/input'
import styles from '@pages/sessions/components/GoalPanel.module.css'

/**
 * Goal 目标面板：展示持久化目标与激活状态，支持编辑、暂停、恢复与清除。
 * 接口拒绝时在卡片内就地显示错误。
 */
export function GoalPanel(props: {
  goal: { text: string; status: 'active' | 'paused' }
  onSave: (text: string) => Promise<string | null>
  onSetStatus: (status: 'active' | 'paused') => Promise<string | null>
  onClear: () => Promise<string | null>
}): ReactElement {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(props.goal.text)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!editing) setText(props.goal.text)
  }, [props.goal.text, editing])

  const run = async (action: () => Promise<string | null>): Promise<void> => {
    setBusy(true)
    setError(null)
    const message = await action()
    setBusy(false)
    if (message !== null) setError(message)
  }

  return (
    <section
      className={`wgt-GoalPanel ${styles.panel}`}
      data-testid="goal-panel"
      aria-label="会话目标"
    >
      <span className={styles.icon} aria-hidden="true">
        <Flag />
      </span>
      <div className={styles.body}>
        <div className={styles.head}>
          <span className={styles.label}>目标</span>
          <Badge variant="secondary" data-testid="goal-status">
            {props.goal.status === 'active' ? '进行中' : '已暂停'}
          </Badge>
        </div>
        {editing ? (
          <Input
            data-testid="goal-input"
            aria-label="编辑目标"
            value={text}
            maxLength={2000}
            onChange={(event) => setText(event.target.value)}
          />
        ) : (
          <div className={styles.text} data-testid="goal-text">
            {props.goal.text}
          </div>
        )}
        {error !== null && (
          <div className={styles.error} role="alert" data-testid="goal-error">
            {error}
          </div>
        )}
      </div>
      <div className={styles.actions}>
        {editing ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setEditing(false)
                setText(props.goal.text)
                setError(null)
              }}
            >
              取消
            </Button>
            <Button
              size="sm"
              data-testid="goal-save"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const message = await props.onSave(text)
                  if (message === null) setEditing(false)
                  return message
                })
              }
            >
              保存
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              size="sm"
              data-testid="goal-edit"
              disabled={busy}
              onClick={() => {
                setEditing(true)
                setError(null)
              }}
            >
              <Pencil />
              编辑
            </Button>
            {props.goal.status === 'active' ? (
              <Button
                variant="outline"
                size="sm"
                data-testid="goal-pause"
                disabled={busy}
                onClick={() => void run(() => props.onSetStatus('paused'))}
              >
                暂停
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                data-testid="goal-resume"
                disabled={busy}
                onClick={() => void run(() => props.onSetStatus('active'))}
              >
                <Play />
                继续
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              data-testid="goal-clear"
              disabled={busy}
              onClick={() => void run(() => props.onClear())}
            >
              {props.goal.status === 'paused' ? <RotateCcw /> : <Trash2 />}
              清除
            </Button>
          </>
        )}
      </div>
    </section>
  )
}
