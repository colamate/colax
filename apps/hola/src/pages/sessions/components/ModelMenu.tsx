/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Check, ChevronDown, Cpu, Search } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Input } from '@/widgets/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/widgets/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/widgets/ui/select'
import { cx } from '@/widgets/lib/cx'
import type { ModelModality } from '../../../widgets/api/interface/providers'
import type { ModelSelection } from '../interface/types'
import {
  contextOptions,
  filterModelChoices,
  outputOptions,
  reasoningOptions,
} from '../lib/model-menu'
import type { ModelChoice } from './Composer'
import styles from './ModelMenu.module.css'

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

/**
 * 输入区的模型选择器：向上展开的浮层，左侧搜索并选择模型，右侧配置会话级参数。
 * 所有参数都用选择器，避免用户输入非法 token 数。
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
  const [effort, setEffort] = useState('')
  const [context, setContext] = useState('')
  const [output, setOutput] = useState('')

  const filtered = useMemo(() => filterModelChoices(props.choices, query), [props.choices, query])
  const selectedChoice = props.choices.find((choice) => choice.id === selectedId) ?? null

  // 每次打开按会话当前值回填；关闭后丢弃草稿，避免残留上次选择。
  useEffect(() => {
    if (!open) {
      return
    }
    setQuery('')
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
  const effortOptions = reasoningOptions(selectedChoice)
  const contextOptionList = contextOptions(selectedChoice, parseSelectionValue(context))
  const outputOptionList = outputOptions(selectedChoice, parseSelectionValue(output))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cx(styles.trigger, props.className)}
          aria-label="模型与参数"
          disabled={props.disabled === true}
        >
          <Cpu />
          {props.hasSelection ? props.currentLabel : props.defaultModelLabel}
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={8} className={styles.content}>
        <div className={styles.layout}>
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
            <div className={styles.list} role="listbox" aria-label="模型列表">
              <button
                type="button"
                role="option"
                aria-selected={isDefault}
                className={cx(styles.item, isDefault && styles.itemActive)}
                onClick={() => choose(null)}
              >
                <span className={styles.itemMain}>
                  <span className={styles.itemName}>跟随默认</span>
                  <span className={styles.itemMeta}>{props.defaultModelLabel}</span>
                </span>
                {isDefault && <Check className={styles.check} />}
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
                    onClick={() => choose(choice)}
                  >
                    <span className={styles.itemMain}>
                      <span className={styles.itemName}>{choice.model}</span>
                      <span className={styles.itemMeta}>{choice.label}</span>
                    </span>
                    <span className={styles.itemTags}>
                      {choice.modalities.map((modality: ModelModality) => (
                        <span key={modality} className={styles.tag}>
                          {MODALITY_LABELS[modality] ?? modality}
                        </span>
                      ))}
                    </span>
                    {active && <Check className={styles.check} />}
                  </button>
                )
              })}
              {filtered.length === 0 && (
                <div className={styles.empty}>没有匹配的模型，试试模型名或供应商名。</div>
              )}
            </div>
          </div>

          <div className={styles.configPane}>
            {isDefault ? (
              <div className={styles.configEmpty}>
                <div className={styles.configTitle}>跟随默认</div>
                <p className={styles.configHint}>
                  使用默认供应商的默认模型；选择具体模型后可在这里覆盖会话参数。
                </p>
              </div>
            ) : (
              <>
                <div className={styles.configHead}>
                  <div className={styles.configTitle}>{selectedChoice.model}</div>
                  <div className={styles.configSub}>{selectedChoice.label}</div>
                </div>
                <label className={styles.field}>
                  <span className={styles.label}>上下文大小</span>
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
                <label className={styles.field}>
                  <span className={styles.label}>推理等级</span>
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
                <p className={styles.configHint}>参数仅作用于当前会话，不修改供应商配置。</p>
              </>
            )}
          </div>
        </div>

        <div className={styles.footer}>
          <span className={styles.footerHint}>
            {selectedChoice === null ? '未选择具体模型' : selectedChoice.model}
          </span>
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button size="sm" onClick={apply}>
            应用
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
