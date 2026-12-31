/**
 * @name SceneTemplatesDialog.tsx
 * @description 四场景模版弹窗：官方模版优先、变量表单、一键起会话并发送首条提示词。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'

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
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Spinner } from '@widget/ui/spinner'
import { api } from '@widget/api/api'
import { describe } from '@widget/lib/describe-error'
import type { HubTemplateItem } from '@widget/api/interface/hub'
import {
  isTemplateReady,
  renderTemplatePrompt,
  SCENES,
  type SceneId,
} from '@pages/sessions/lib/scene'
import styles from '@pages/sessions/components/SceneTemplatesDialog.module.css'

/** 官方内置模版排在自定义/Hub 模版之前；停用模版不进入可选列表。 */
function sortTemplates(items: readonly HubTemplateItem[]): HubTemplateItem[] {
  const enabled = items.filter((item) => item.enabled !== false)
  return [
    ...enabled.filter((item) => item.source === 'builtin'),
    ...enabled.filter((item) => item.source !== 'builtin'),
  ]
}

/** 场景模版弹窗属性。 */
export interface SceneTemplatesDialogProps {
  open: boolean
  scene: SceneId
  onOpenChange: (open: boolean) => void
  /** 后端已创建会话并返回渲染后的提示词，交给父级选中会话并走现有聊天发送流程。 */
  onStart: (sessionId: string, prompt: string) => Promise<void> | void
}

/**
 * 场景模版弹窗：按当前场景加载模版，填写变量后调用 `/hub/templates/:id/start`。
 * 错误就地展示并允许重试；关闭由 Base UI Dialog 处理 Esc 与焦点归还。
 */
export function SceneTemplatesDialog(props: SceneTemplatesDialogProps): ReactElement {
  const [templates, setTemplates] = useState<HubTemplateItem[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const load = useCallback(async (): Promise<void> => {
    setLoading(true)
    setLoadError(null)
    setStartError(null)
    try {
      const result = await api.listTemplates(props.scene)
      const items = sortTemplates(result.items)
      setTemplates(items)
      setSelectedId(items[0]?.id ?? null)
      setValues({})
    } catch (caught) {
      setTemplates([])
      setSelectedId(null)
      setLoadError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [props.scene])

  // 打开或切换场景时重新拉取；不在后台静默刷新，避免覆盖用户已填写的变量。
  useEffect(() => {
    if (!props.open) return
    void load()
  }, [props.open, load])

  const selected = useMemo(
    () => templates.find((item) => item.id === selectedId) ?? null,
    [templates, selectedId],
  )
  const ready = selected !== null && !starting && isTemplateReady(selected.variables, values)
  const preview = selected === null ? '' : renderTemplatePrompt(selected.prompt, values)
  const sceneLabel = SCENES.find((item) => item.id === props.scene)?.label ?? props.scene

  const selectTemplate = (item: HubTemplateItem): void => {
    setSelectedId(item.id)
    setStartError(null)
    setValues((current) =>
      Object.fromEntries(item.variables.map((name) => [name, current[name] ?? ''])),
    )
  }

  const submit = async (): Promise<void> => {
    if (!ready || selected === null) return
    setStarting(true)
    setStartError(null)
    try {
      const result = await api.startTemplate(selected.id, values)
      await props.onStart(result.session.id, result.prompt)
      props.onOpenChange(false)
    } catch (caught) {
      setStartError(describe(caught))
    } finally {
      setStarting(false)
    }
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>从模版开始</DialogTitle>
          <DialogDescription>
            {sceneLabel}场景 · 官方模版已预置，填写变量后一键创建会话并自动开始对话。
          </DialogDescription>
        </DialogHeader>
        <form
          className={styles.body}
          data-testid="scene-templates-dialog"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          {loading ? (
            <div className={styles.loading} data-testid="template-loading">
              <Spinner data-motion-essential />
              <span>正在加载场景模版…</span>
            </div>
          ) : loadError !== null ? (
            <Alert variant="destructive" data-testid="template-load-error">
              <div>{loadError}</div>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                重新加载
              </Button>
            </Alert>
          ) : templates.length === 0 ? (
            <div className={styles.empty} data-testid="template-empty">
              <p>该场景暂无可用模版</p>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                刷新
              </Button>
            </div>
          ) : (
            <div className={styles.grid}>
              <div className={styles.list} role="listbox" aria-label="场景模版列表">
                {templates.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={item.id === selectedId}
                    className={styles.card}
                    data-active={item.id === selectedId ? 'true' : 'false'}
                    data-testid={`template-item-${item.id}`}
                    onClick={() => selectTemplate(item)}
                  >
                    <span className={styles.cardHead}>
                      <span className={styles.cardName}>{item.name}</span>
                      {item.source === 'builtin' && (
                        <span className={styles.officialBadge}>官方</span>
                      )}
                    </span>
                    <span className={styles.cardDescription}>{item.description}</span>
                  </button>
                ))}
              </div>
              <div className={styles.form}>
                {selected !== null && (
                  <>
                    <div className={styles.formTitle}>{selected.name}</div>
                    {selected.variables.length === 0 ? (
                      <p className={styles.noVariables}>该模版无需填写变量，可直接开始。</p>
                    ) : (
                      selected.variables.map((name) => (
                        <div key={name} className={styles.field}>
                          <Label htmlFor={`template-var-${name}`}>{name}</Label>
                          <Input
                            id={`template-var-${name}`}
                            data-testid={`template-var-${name}`}
                            value={values[name] ?? ''}
                            placeholder={`请输入${name}`}
                            disabled={starting}
                            onChange={(event) =>
                              setValues((current) => ({ ...current, [name]: event.target.value }))
                            }
                          />
                        </div>
                      ))
                    )}
                    <div className={styles.preview}>
                      <div className={styles.previewLabel}>提示词预览</div>
                      <p className={styles.previewText}>{preview}</p>
                    </div>
                  </>
                )}
                {startError !== null && (
                  <Alert variant="destructive" data-testid="template-error">
                    <div>{startError}</div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!ready}
                      onClick={() => void submit()}
                    >
                      重试
                    </Button>
                  </Alert>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={starting}
              onClick={() => props.onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" disabled={!ready} data-testid="template-submit">
              {starting ? (
                <>
                  <Spinner data-motion-essential />
                  正在创建…
                </>
              ) : (
                '开始会话'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
