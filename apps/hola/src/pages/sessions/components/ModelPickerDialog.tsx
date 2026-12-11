/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useMemo, useState, type FormEvent, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/widgets/ui/dialog'
import { Input } from '@/widgets/ui/input'
import { Label } from '@/widgets/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/widgets/ui/select'
import { formatContextWindow } from '../lib/provider-models'
import type { ModelChoice } from './Composer'
import type { ModelSelection } from '../interface/types'
import styles from './ModelPickerDialog.module.css'

/** 会话模型参数：模型 + 推理等级 + 上下文 + 输出上限。 */
export type { ModelSelection } from '../interface/types'

const DEFAULT_KEY = '__default__'

const EFFORT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: '模型默认' },
  { value: 'off', label: '关闭' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'max', label: '最高' },
]

const MODALITY_LABELS: Record<string, string> = {
  text: '文本',
  image: '图片',
  video: '视频',
  audio: '音频',
}

const EMPTY_SELECTION: ModelSelection = {
  providerKind: null,
  model: null,
  reasoningEffort: null,
  contextWindow: null,
  maxOutput: null,
}

/**
 * 会话模型选择器：使用方在此选择模型并覆盖推理等级、上下文与输出上限。
 * 参数只作用于当前会话，不修改供应商或模型目录配置。
 */
export function ModelPickerDialog(props: {
  open: boolean
  current: ModelSelection
  choices: readonly ModelChoice[]
  defaultModelLabel: string
  onOpenChange: (open: boolean) => void
  onApply: (next: ModelSelection) => void
}): ReactElement {
  const [selectedKey, setSelectedKey] = useState(DEFAULT_KEY)
  const [effort, setEffort] = useState('')
  const [context, setContext] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState<string | null>(null)

  // 每次打开按当前会话值回填，取消后再次打开不会残留上次草稿。
  useEffect(() => {
    if (!props.open) {
      return
    }
    setSelectedKey(
      props.current.providerKind === null || props.current.model === null
        ? DEFAULT_KEY
        : `${props.current.providerKind}|${props.current.model}`,
    )
    setEffort(props.current.reasoningEffort ?? '')
    setContext(props.current.contextWindow === null ? '' : String(props.current.contextWindow))
    setOutput(props.current.maxOutput === null ? '' : String(props.current.maxOutput))
    setError(null)
  }, [props.open, props.current])

  const selectedChoice = props.choices.find(
    (choice) => `${choice.kind}|${choice.model}` === selectedKey,
  )

  const effortOptions = useMemo(() => {
    const supported = selectedChoice?.reasoningEfforts
    if (supported === null || supported === undefined || supported.length === 0) {
      return EFFORT_OPTIONS
    }
    const allowed = new Set(['off', ...supported])
    return EFFORT_OPTIONS.filter((option) => option.value === '' || allowed.has(option.value))
  }, [selectedChoice])

  /** 切换模型时用目录默认值预填上下文/输出，用户仍可覆盖。 */
  const chooseModel = (key: string): void => {
    setSelectedKey(key)
    if (key === DEFAULT_KEY) {
      return
    }
    const choice = props.choices.find((item) => `${item.kind}|${item.model}` === key)
    if (choice === undefined) {
      return
    }
    setContext(choice.contextWindow === null ? '' : String(choice.contextWindow))
    setOutput(choice.maxOutput === null ? '' : String(choice.maxOutput))
    setEffort('')
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const contextWindow = parseTokenField(context)
    if (context.trim() !== '' && contextWindow === null) {
      setError('上下文大小必须是正整数')
      return
    }
    const maxOutput = parseTokenField(output)
    if (output.trim() !== '' && maxOutput === null) {
      setError('输出大小必须是正整数')
      return
    }
    const base =
      selectedChoice === undefined
        ? EMPTY_SELECTION
        : { providerKind: selectedChoice.kind, model: selectedChoice.model }
    props.onApply({
      ...base,
      reasoningEffort: effort === '' ? null : (effort as ModelSelection['reasoningEffort']),
      contextWindow,
      maxOutput,
    })
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>模型与参数</DialogTitle>
          <DialogDescription>参数只作用于当前会话，不影响供应商配置。</DialogDescription>
        </DialogHeader>
        <form className={styles.form} onSubmit={submit}>
          <div className={styles.field}>
            <Label>模型</Label>
            <Select value={selectedKey} onValueChange={(value: string) => chooseModel(value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={DEFAULT_KEY}>跟随默认 · {props.defaultModelLabel}</SelectItem>
                {props.choices.map((choice) => (
                  <SelectItem
                    key={`${choice.kind}|${choice.model}`}
                    value={`${choice.kind}|${choice.model}`}
                  >
                    {choice.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedChoice !== undefined && (
              <div className={styles.meta}>
                {selectedChoice.modalities.map((modality) => (
                  <span key={modality} className={styles.tag}>
                    {MODALITY_LABELS[modality] ?? modality}
                  </span>
                ))}
                {formatContextWindow(selectedChoice.contextWindow) !== '' && (
                  <span className={styles.metaText}>
                    目录上下文 {formatContextWindow(selectedChoice.contextWindow)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className={styles.field}>
            <Label>推理等级</Label>
            <Select value={effort} onValueChange={(value: string) => setEffort(value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {effortOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className={styles.hint}>模型支持时按该等级请求，不支持则保持默认。</div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <Label htmlFor="session-context">上下文大小</Label>
              <Input
                id="session-context"
                type="number"
                inputMode="numeric"
                min={1}
                value={context}
                onChange={(event) => setContext(event.target.value)}
                placeholder={
                  selectedChoice === undefined ||
                  formatContextWindow(selectedChoice.contextWindow) === ''
                    ? '跟随模型'
                    : `跟随模型 · ${formatContextWindow(selectedChoice.contextWindow)}`
                }
              />
            </div>
            <div className={styles.field}>
              <Label htmlFor="session-output">输出大小</Label>
              <Input
                id="session-output"
                type="number"
                inputMode="numeric"
                min={1}
                value={output}
                onChange={(event) => setOutput(event.target.value)}
                placeholder={
                  selectedChoice === undefined || selectedChoice.maxOutput === null
                    ? '跟随模型'
                    : `跟随模型 · ${String(selectedChoice.maxOutput)}`
                }
              />
            </div>
          </div>

          {error !== null && <div className={styles.error}>{error}</div>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit">应用</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** 解析正整数 token 输入；空返回 null，非法也返回 null（由调用方判断空值）。 */
function parseTokenField(value: string): number | null {
  if (value.trim() === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}
