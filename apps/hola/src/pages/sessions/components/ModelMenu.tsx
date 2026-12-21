/**
 * @name ModelMenu.tsx
 * @description 会话模型参数：落库前把空字符串统一转成 null。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, ChevronDown, Cpu, Search } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Input } from '@widget/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@widget/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { cx } from '@widget/lib/cx'
import type { ModelModality } from '@widget/api/interface/providers'
import type { ModelSelection } from '@pages/sessions/interface/types'
import {
  contextOptions,
  filterModelChoices,
  outputOptions,
  reasoningOptions,
} from '@pages/sessions/lib/model-menu'
import { formatContextWindow } from '@pages/sessions/lib/provider-models'
import type { ModelChoice } from '@pages/sessions/components/Composer'
import styles from '@pages/sessions/components/ModelMenu.module.css'

const DEFAULT_KEY = '__default__'

const MODALITY_LABELS: Record<string, string> = {
  text: '文本',
  image: '图片',
  video: '视频',
  audio: '音频',
}

/** 会话模型参数：落库前把空字符串统一转成 null。 */
function parseSelectionValue(value: string): number | null {
  if (value === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

/** 从 `供应商 · 模型` 的完整表达里取供应商名用于列表右列。 */
function providerOf(choice: ModelChoice): string {
  const suffix = ` · ${choice.model}`
  return choice.label.endsWith(suffix) ? choice.label.slice(0, -suffix.length) : choice.label
}

/**
 * 输入区的模型选择器：向上展开，右侧选模型，左侧看属性并配置会话参数。
 * 列表单行固定为「模型名 / 运营商 / 勾选位」，悬停即预览属性。
 */
export function ModelMenu(props: {
  className?: string
  currentLabel: string
  hasSelection: boolean
  current: ModelSelection
  choices: readonly ModelChoice[]
  defaultModelLabel: string
  disabled?: boolean
  onApply: (next: ModelSelection) => void
}): ReactElement {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(DEFAULT_KEY)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [effort, setEffort] = useState('')
  const [context, setContext] = useState('')
  const [output, setOutput] = useState('')

  const filtered = useMemo(() => filterModelChoices(props.choices, query), [props.choices, query])
  const selectedChoice = props.choices.find((choice) => choice.id === selectedId) ?? null
  // 属性区跟随悬停；没悬停时回落到已选模型，默认项展示默认说明。
  const previewChoice =
    hoveredId === null || hoveredId === DEFAULT_KEY
      ? selectedChoice
      : (props.choices.find((choice) => choice.id === hoveredId) ?? selectedChoice)
  const previewIsDefault =
    hoveredId === DEFAULT_KEY || (hoveredId === null && selectedChoice === null)

  // 每次打开按会话当前值回填；关闭后丢弃草稿，避免残留上次选择。
  useEffect(() => {
    if (!open) {
      return
    }
    setQuery('')
    setHoveredId(null)
    const matched = props.choices.find(
      (choice) =>
        choice.kind === props.current.providerKind && choice.model === props.current.model,
    )
    setSelectedId(matched?.id ?? DEFAULT_KEY)
    setEffort(props.current.reasoningEffort ?? '')
    setContext(props.current.contextWindow === null ? '' : String(props.current.contextWindow))
    setOutput(props.current.maxOutput === null ? '' : String(props.current.maxOutput))
  }, [open, props.choices, props.current])

  const choose = (choice: ModelChoice | null): void => {
    setSelectedId(choice?.id ?? DEFAULT_KEY)
    setEffort('')
    setContext('')
    setOutput('')
  }

  const apply = (): void => {
    props.onApply(
      selectedChoice === null
        ? {
            providerKind: null,
            model: null,
            reasoningEffort: null,
            contextWindow: null,
            maxOutput: null,
          }
        : {
            providerKind: selectedChoice.kind,
            model: selectedChoice.model,
            reasoningEffort: effort === '' ? null : (effort as ModelSelection['reasoningEffort']),
            contextWindow: parseSelectionValue(context),
            maxOutput: parseSelectionValue(output),
          },
    )
    setOpen(false)
  }

  const isDefault = selectedChoice === null
  // 「跟随默认」也展示默认模型的真实容量；没有值时不渲染。
  const defaultChoice =
    props.choices.find((choice) => choice.label === props.defaultModelLabel) ?? null
  const capabilityChoice = selectedChoice ?? defaultChoice
  const effectiveContext = capabilityChoice?.contextWindow ?? props.current.contextWindow ?? null
  const effectiveOutput = capabilityChoice?.maxOutput ?? props.current.maxOutput ?? null
  const capabilityTitle = [
    effectiveContext === null ? null : `上下文 ${formatContextWindow(effectiveContext)}`,
    effectiveOutput === null ? null : `最大输出 ${formatContextWindow(effectiveOutput)}`,
  ]
    .filter((item): item is string => item !== null)
    .join(' · ')
  const effortOptions = reasoningOptions(selectedChoice)
  const contextOptionList = contextOptions(selectedChoice, parseSelectionValue(context))
  const outputOptionList = outputOptions(selectedChoice, parseSelectionValue(output))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cx('wgt-ModelMenu', styles.trigger, props.className)}
          aria-label="模型与参数"
          title={capabilityTitle === '' ? undefined : capabilityTitle}
          disabled={props.disabled === true}
        >
          <Cpu />
          {props.hasSelection ? props.currentLabel : props.defaultModelLabel}
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={8} className={styles.content}>
        <div className={styles.layout}>
          <aside className={styles.sidePane}>
            <div className={styles.attrs}>
              {previewChoice === null || previewIsDefault ? (
                <>
                  <div className={styles.attrName}>
                    <span className={styles.attrNameText}>跟随默认</span>
                  </div>
                  <div className={styles.attrProvider}>{props.defaultModelLabel}</div>
                  <p className={styles.attrHint}>
                    使用默认供应商的默认模型；选择具体模型后可在这里覆盖会话参数。
                  </p>
                  {capabilityTitle !== '' && <p className={styles.attrHint}>{capabilityTitle}</p>}
                </>
              ) : (
                <>
                  <div className={styles.attrName} title={previewChoice.model}>
                    <span className={styles.attrNameText}>{previewChoice.model}</span>
                  </div>
                  <div className={styles.attrProvider} title={providerOf(previewChoice)}>
                    {providerOf(previewChoice)}
                  </div>
                  <div className={styles.attrGroup}>
                    <span className={styles.attrLabel}>支持类型</span>
                    <span className={styles.attrTags}>
                      {previewChoice.modalities.map((modality: ModelModality) => (
                        <span key={modality} className={styles.tag}>
                          {MODALITY_LABELS[modality] ?? modality}
                        </span>
                      ))}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className={styles.config}>
              {isDefault ? (
                <p className={styles.configHint}>选择具体模型后可配置会话参数。</p>
              ) : (
                <>
                  <label className={styles.field}>
                    <span className={styles.label}>推理强度</span>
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
                  </label>
                  {effectiveContext !== null && (
                    <label className={styles.field}>
                      <span className={styles.label}>上下文窗口</span>
                      <Select value={context} onValueChange={(value: string) => setContext(value)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {contextOptionList.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  )}
                  {effectiveOutput !== null && (
                    <label className={styles.field}>
                      <span className={styles.label}>最大输出</span>
                      <Select value={output} onValueChange={(value: string) => setOutput(value)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {outputOptionList.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  )}
                </>
              )}
            </div>

            <div className={styles.footer}>
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button size="sm" onClick={apply}>
                应用
              </Button>
            </div>
          </aside>

          <div className={styles.listPane}>
            <div className={styles.searchRow}>
              <Search className={styles.searchIcon} />
              <Input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索模型或供应商"
                aria-label="搜索模型或供应商"
                className={styles.searchInput}
              />
            </div>
            <div
              className={styles.list}
              role="listbox"
              aria-label="模型列表"
              onMouseLeave={() => setHoveredId(null)}
            >
              <button
                type="button"
                role="option"
                aria-selected={isDefault}
                className={cx(styles.item, isDefault && styles.itemActive)}
                onMouseEnter={() => setHoveredId(DEFAULT_KEY)}
                onFocus={() => setHoveredId(DEFAULT_KEY)}
                onClick={() => choose(null)}
              >
                <span className={styles.itemName}>跟随默认</span>
                <span className={styles.itemProvider}>{props.defaultModelLabel}</span>
                <span className={styles.itemCheck}>
                  {isDefault && <Check className={styles.check} />}
                </span>
              </button>
              {filtered.map((choice) => {
                const active = choice.id === selectedId
                return (
                  <button
                    key={choice.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={cx(styles.item, active && styles.itemActive)}
                    onMouseEnter={() => setHoveredId(choice.id)}
                    onFocus={() => setHoveredId(choice.id)}
                    onClick={() => choose(choice)}
                  >
                    <span className={styles.itemName} title={choice.model}>
                      {choice.model}
                    </span>
                    <span className={styles.itemProvider} title={providerOf(choice)}>
                      {providerOf(choice)}
                    </span>
                    <span className={styles.itemCheck}>
                      {active && <Check className={styles.check} />}
                    </span>
                  </button>
                )
              })}
              {filtered.length === 0 && (
                <div className={styles.empty}>没有匹配的模型，试试模型名或供应商名。</div>
              )}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
