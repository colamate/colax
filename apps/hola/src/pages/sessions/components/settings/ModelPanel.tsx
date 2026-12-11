/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Pencil, Star, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { ConfirmDialog } from '@/widgets/ui/confirm-dialog'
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
import { Spinner } from '@/widgets/ui/spinner'
import { Switch } from '@/widgets/ui/switch'
import { cx } from '@/widgets/lib/cx'
import { api } from '../../../../widgets/api/api'
import type {
  ModelModality,
  ProviderItem,
  ProviderModelDraft,
  ProviderModelItem,
} from '../../../../widgets/api/interface/providers'
import { describe } from '../../../../widgets/lib/describe-error'
import {
  formatContextWindow,
  formatModelPrice,
  parseOptionalInt,
  parseOptionalPrice,
} from '../../lib/provider-models'
import styles from './ModelPanel.module.css'

/** 可配置的模型输入类型；文本恒为默认能力。 */
const MODALITY_OPTIONS: ReadonlyArray<{ value: ModelModality; label: string }> = [
  { value: 'text', label: '文本' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
  { value: 'audio', label: '音频' },
]

/** 编辑弹窗草稿：容量与价格都以字符串承接输入，保存时再解析。 */
interface ModelDraft {
  contextWindow: string
  maxOutput: string
  inputPrice: string
  outputPrice: string
  enabled: boolean
  modalities: ModelModality[]
}

interface EditTarget {
  provider: ProviderItem
  model: ProviderModelItem
}

interface RemoveTarget {
  provider: ProviderItem
  model: ProviderModelItem
}

/**
 * 模型管理：打开即拉取所有供应商的模型目录，按供应商分组统一管理。
 * 可直接启停模型、调整输入类型、容量与单价；默认模型不可移除或停用。
 */
export function ModelPanel(): ReactElement {
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<EditTarget | null>(null)
  const [draft, setDraft] = useState<ModelDraft>({
    contextWindow: '',
    maxOutput: '',
    inputPrice: '',
    outputPrice: '',
    enabled: true,
    modalities: ['text'],
  })
  const [pendingRemove, setPendingRemove] = useState<RemoveTarget | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await api.listProviders()
      setProviders(result.providers)
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openEditor = (provider: ProviderItem, model: ProviderModelItem): void => {
    setError(null)
    setEditing({ provider, model })
    setDraft({
      contextWindow: model.contextWindow === null ? '' : String(model.contextWindow),
      maxOutput: model.maxOutput === null ? '' : String(model.maxOutput),
      inputPrice: model.inputPrice === null ? '' : String(model.inputPrice),
      outputPrice: model.outputPrice === null ? '' : String(model.outputPrice),
      enabled: model.enabled,
      modalities: [...model.modalities],
    })
  }

  const patchModels = async (
    provider: ProviderItem,
    models: readonly ProviderModelDraft[],
  ): Promise<void> => {
    await api.updateProvider(provider.id, { models })
    await load()
  }

  const setDefault = async (provider: ProviderItem, model: ProviderModelItem): Promise<void> => {
    try {
      await api.updateProvider(provider.id, { model: model.model })
      toast.success('已设为默认模型')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const toggleEnabled = async (
    provider: ProviderItem,
    model: ProviderModelItem,
    enabled: boolean,
  ): Promise<void> => {
    if (!enabled && provider.model === model.model) {
      toast.error('默认模型不能停用，请先把其他模型设为默认')
      return
    }
    try {
      await patchModels(
        provider,
        provider.models.map((item) =>
          buildDraft(item, item.model === model.model ? { enabled } : {}),
        ),
      )
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const toggleDraftModality = (value: ModelModality): void => {
    setDraft((current) => {
      const active = current.modalities.includes(value)
      if (value === 'text') {
        return { ...current, modalities: ['text'] }
      }
      const next = active
        ? current.modalities.filter((item) => item !== value)
        : [...current.modalities, value]
      return { ...current, modalities: next.length === 0 ? ['text'] : next }
    })
  }

  const saveDraft = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (editing === null) {
      return
    }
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
      await patchModels(
        editing.provider,
        editing.provider.models.map((item) =>
          item.model === editing.model.model
            ? buildDraft(item, {
                contextWindow: parseOptionalInt(draft.contextWindow),
                maxOutput: parseOptionalInt(draft.maxOutput),
                inputPrice: parseOptionalPrice(draft.inputPrice),
                outputPrice: parseOptionalPrice(draft.outputPrice),
                enabled: draft.enabled,
                modalities: draft.modalities,
              })
            : buildDraft(item),
        ),
      )
      toast.success('模型信息已保存')
      setEditing(null)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (target: RemoveTarget): Promise<void> => {
    if (target.provider.model === target.model.model) {
      setPendingRemove(null)
      return
    }
    try {
      await patchModels(
        target.provider,
        target.provider.models
          .filter((item) => item.model !== target.model.model)
          .map((item) => buildDraft(item)),
      )
      toast.success('模型已从目录移除')
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setPendingRemove(null)
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <div>
          <div className={styles.title}>模型管理</div>
          <div className={styles.hint}>
            打开即拉取全部供应商的模型；这里统一管理启停、输入类型、容量与单价（USD / 百万
            tokens）。
          </div>
        </div>
      </div>

      {providers.length === 0 ? (
        <div className={styles.empty}>还没有供应商，请先在“供应商”中录入模型。</div>
      ) : (
        <div className={styles.stack}>
          {providers.map((provider) => (
            <Card key={provider.id} className={styles.card}>
              <CardContent className={styles.cardBody}>
                <div className={styles.providerHead}>
                  <span className={styles.providerName}>{provider.label}</span>
                  {provider.isDefault && <Badge>默认供应商</Badge>}
                  {!provider.enabled && <Badge variant="outline">已停用</Badge>}
                  <span className={styles.providerMeta}>
                    {provider.models.length === 0
                      ? '未配置模型'
                      : `${String(provider.models.length)} 个模型`}
                  </span>
                </div>
                {provider.models.length === 0 ? (
                  <div className={styles.muted}>
                    该供应商没有模型目录，可在“供应商”中检测模型后自动写入。
                  </div>
                ) : (
                  <div className={styles.table}>
                    <div className={styles.tableHead}>
                      <span>模型</span>
                      <span>上下文</span>
                      <span>最大输出</span>
                      <span>输入价格</span>
                      <span>输出价格</span>
                      <span>支持类型</span>
                      <span>启用</span>
                      <span>操作</span>
                    </div>
                    {provider.models.map((model) => {
                      const isDefault = provider.model === model.model
                      const context = formatContextWindow(
                        model.contextWindow ?? provider.contextWindow,
                      )
                      const maxOutput = formatContextWindow(model.maxOutput ?? provider.maxOutput)
                      return (
                        <div key={model.id} className={styles.tableRow}>
                          <span className={styles.modelName}>
                            {model.model}
                            {isDefault && <Badge variant="secondary">默认</Badge>}
                          </span>
                          <span className={styles.cell}>{context === '' ? '继承' : context}</span>
                          <span className={styles.cell}>
                            {maxOutput === '' ? '继承' : maxOutput}
                          </span>
                          <span className={styles.cell}>{formatModelPrice(model.inputPrice)}</span>
                          <span className={styles.cell}>{formatModelPrice(model.outputPrice)}</span>
                          <span className={styles.modalities}>
                            {model.modalities.map((modality) => (
                              <span key={modality} className={styles.modalityTag}>
                                {modalityLabel(modality)}
                              </span>
                            ))}
                          </span>
                          <span className={styles.cell}>
                            <Switch
                              checked={model.enabled}
                              disabled={isDefault}
                              aria-label={`${model.enabled ? '停用' : '启用'} ${model.model}`}
                              onCheckedChange={(enabled) =>
                                void toggleEnabled(provider, model, enabled)
                              }
                            />
                          </span>
                          <span className={styles.actions}>
                            {!isDefault && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void setDefault(provider, model)}
                              >
                                <Star />
                                设为默认
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`编辑 ${model.model}`}
                              onClick={() => openEditor(provider, model)}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={styles.danger}
                              aria-label={`移除 ${model.model}`}
                              disabled={isDefault}
                              onClick={() => setPendingRemove({ provider, model })}
                            >
                              <Trash2 />
                            </Button>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {loading && providers.length === 0 && (
        <div className={styles.loading}>
          <Spinner />
        </div>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent className={styles.dialogContent}>
          <DialogHeader>
            <DialogTitle>编辑模型</DialogTitle>
            <DialogDescription>
              {editing === null ? '' : `${editing.provider.label} · ${editing.model.model}`}
            </DialogDescription>
          </DialogHeader>
          <form className={styles.form} onSubmit={(event) => void saveDraft(event)}>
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
                    onClick={() => toggleDraftModality(option.value)}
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
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingRemove !== null}
        title="从目录移除该模型？"
        description="只从供应商目录移除，不影响其他供应商或已保存会话。"
        confirmText="移除"
        onOpenChange={(open) => {
          if (!open) setPendingRemove(null)
        }}
        onConfirm={() => {
          if (pendingRemove !== null) void remove(pendingRemove)
        }}
      />
    </div>
  )
}

/** 把服务端模型条目转成整单替换用的草稿，可按需覆盖字段。 */
function buildDraft(
  item: ProviderModelItem,
  patch: Partial<ProviderModelDraft> = {},
): ProviderModelDraft {
  return {
    model: item.model,
    contextWindow: item.contextWindow,
    maxOutput: item.maxOutput,
    inputPrice: item.inputPrice,
    outputPrice: item.outputPrice,
    enabled: item.enabled,
    modalities: [...item.modalities],
    ...patch,
  }
}

/** 输入类型的中文标签；未知值原样展示，避免静默丢失。 */
function modalityLabel(value: string): string {
  return MODALITY_OPTIONS.find((option) => option.value === value)?.label ?? value
}
