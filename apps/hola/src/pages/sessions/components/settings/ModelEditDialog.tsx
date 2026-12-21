/**
 * @name ModelEditDialog.tsx
 * @description 提交给上层的模型属性，容量与价格已完成解析。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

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
import { Switch } from '@widget/ui/switch'
import { cx } from '@widget/lib/cx'
import type { ModelModality, ProviderModelItem } from '@widget/api/interface/providers'
import { describe } from '@widget/lib/describe-error'
import {
  MODALITY_OPTIONS,
  parseOptionalInt,
  parseOptionalPrice,
} from '@pages/sessions/lib/provider-models'
import styles from '@pages/sessions/components/settings/ModelEditDialog.module.css'

/** 提交给上层的模型属性，容量与价格已完成解析。 */
export interface ModelAttributes {
  contextWindow: number | null
  maxOutput: number | null
  inputPrice: number | null
  outputPrice: number | null
  enabled: boolean
  modalities: ModelModality[]
}

/** 弹窗目标：供应商名称用于副标题，模型提供初始值。 */
export interface ModelEditTarget {
  providerLabel: string
  model: ProviderModelItem
}

interface ModelEditDialogProps {
  target: ModelEditTarget | null
  onClose: () => void
  /** 保存回调；抛错时弹窗保留并就地展示错误。 */
  onSubmit: (target: ModelEditTarget, attributes: ModelAttributes) => Promise<void>
}

/** 编辑草稿：容量与价格以字符串承接输入，保存时再解析。 */
interface ModelDraft {
  contextWindow: string
  maxOutput: string
  inputPrice: string
  outputPrice: string
  enabled: boolean
  modalities: ModelModality[]
}

/**
 * 单个模型的属性编辑弹窗。
 * 容量、价格、输入类型与启停都在这里维护，保存由上层负责持久化。
 */
export function ModelEditDialog(props: ModelEditDialogProps): ReactElement {
  const model = props.target?.model
  return (
    <Dialog
      open={props.target !== null}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <DialogContent className={`wgt-ModelEditDialog ${styles.dialogContent}`}>
        <DialogHeader>
          <DialogTitle>编辑模型</DialogTitle>
          <DialogDescription>
            {props.target === null
              ? ''
              : `${props.target.providerLabel} · ${props.target.model.model}`}
          </DialogDescription>
        </DialogHeader>
        {/* 以模型 id 作 key，切换目标时重置草稿，避免沿用上一个模型的值。 */}
        {model !== undefined && (
          <ModelEditForm
            key={model.id}
            target={{ providerLabel: props.target?.providerLabel ?? '', model }}
            onClose={props.onClose}
            onSubmit={props.onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

interface ModelEditFormProps {
  target: ModelEditTarget
  onClose: () => void
  onSubmit: (target: ModelEditTarget, attributes: ModelAttributes) => Promise<void>
}

function ModelEditForm(props: ModelEditFormProps): ReactElement {
  const { model } = props.target
  const [draft, setDraft] = useState<ModelDraft>({
    contextWindow: model.contextWindow === null ? '' : String(model.contextWindow),
    maxOutput: model.maxOutput === null ? '' : String(model.maxOutput),
    inputPrice: model.inputPrice === null ? '' : String(model.inputPrice),
    outputPrice: model.outputPrice === null ? '' : String(model.outputPrice),
    enabled: model.enabled,
    modalities: [...model.modalities],
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleModality = (value: ModelModality): void => {
    setDraft((current) => {
      // 文本是基础能力，点文本即回到纯文本；取消其他类型时至少保留文本。
      if (value === 'text') {
        return { ...current, modalities: ['text'] }
      }
      const active = current.modalities.includes(value)
      const next = active
        ? current.modalities.filter((item) => item !== value)
        : [...current.modalities, value]
      return { ...current, modalities: next.length === 0 ? ['text'] : next }
    })
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (draft.inputPrice.trim() !== '' && parseOptionalPrice(draft.inputPrice) === null) {
      setError('输入价格必须是非负数字')
      return
    }
    if (draft.outputPrice.trim() !== '' && parseOptionalPrice(draft.outputPrice) === null) {
      setError('输出价格必须是非负数字')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await props.onSubmit(props.target, {
        contextWindow: parseOptionalInt(draft.contextWindow),
        maxOutput: parseOptionalInt(draft.maxOutput),
        inputPrice: parseOptionalPrice(draft.inputPrice),
        outputPrice: parseOptionalPrice(draft.outputPrice),
        enabled: draft.enabled,
        modalities: draft.modalities,
      })
      toast.success('模型信息已保存')
      props.onClose()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <div className={styles.grid2}>
        <div className={styles.field}>
          <Label htmlFor="model-context">上下文长度</Label>
          <Input
            id="model-context"
            type="number"
            inputMode="numeric"
            min={1}
            value={draft.contextWindow}
            onChange={(event) =>
              setDraft((current) => ({ ...current, contextWindow: event.target.value }))
            }
            placeholder="继承供应商级"
          />
        </div>
        <div className={styles.field}>
          <Label htmlFor="model-max-output">最大输出</Label>
          <Input
            id="model-max-output"
            type="number"
            inputMode="numeric"
            min={1}
            value={draft.maxOutput}
            onChange={(event) =>
              setDraft((current) => ({ ...current, maxOutput: event.target.value }))
            }
            placeholder="继承供应商级"
          />
        </div>
      </div>
      <div className={styles.grid2}>
        <div className={styles.field}>
          <Label htmlFor="model-input-price">输入价格（USD / 1M）</Label>
          <Input
            id="model-input-price"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.0001}
            value={draft.inputPrice}
            onChange={(event) =>
              setDraft((current) => ({ ...current, inputPrice: event.target.value }))
            }
            placeholder="未设置"
          />
        </div>
        <div className={styles.field}>
          <Label htmlFor="model-output-price">输出价格（USD / 1M）</Label>
          <Input
            id="model-output-price"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.0001}
            value={draft.outputPrice}
            onChange={(event) =>
              setDraft((current) => ({ ...current, outputPrice: event.target.value }))
            }
            placeholder="未设置"
          />
        </div>
      </div>

      <div className={styles.field}>
        <Label>支持类型</Label>
        <div className={styles.modalityPicker}>
          {MODALITY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={cx(
                styles.modalityOption,
                draft.modalities.includes(option.value) && styles.modalityOptionActive,
              )}
              aria-pressed={draft.modalities.includes(option.value)}
              onClick={() => toggleModality(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className={styles.hint}>文本为所有模型的基础能力；其他类型按实际支持勾选。</div>
      </div>

      <div className={styles.switchRow}>
        <div>
          <div className={styles.switchText}>启用模型</div>
          <div className={styles.hint}>停用后不会出现在对话模型选择器中。</div>
        </div>
        <Switch
          checked={draft.enabled}
          onCheckedChange={(enabled) => setDraft((current) => ({ ...current, enabled }))}
        />
      </div>

      {error !== null && <div className={styles.error}>{error}</div>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onClose}>
          取消
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? '保存中…' : '保存'}
        </Button>
      </DialogFooter>
    </form>
  )
}
