/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { ChevronDown, Settings2, Star, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { ConfirmDialog } from '@/widgets/ui/confirm-dialog'
import { Spinner } from '@/widgets/ui/spinner'
import { Switch } from '@/widgets/ui/switch'
import { cx } from '@/widgets/lib/cx'
import { api } from '../../../../widgets/api/api'
import type {
  ProviderItem,
  ProviderModelDraft,
  ProviderModelItem,
} from '../../../../widgets/api/interface/providers'
import { describe } from '../../../../widgets/lib/describe-error'
import {
  collectNewModelIds,
  describeDetectResult,
  formatContextWindow,
  formatModelPrice,
  modalityLabel,
} from '../../lib/provider-models'
import { ModelEditDialog, type ModelAttributes } from './ModelEditDialog'
import styles from './ModelPanel.module.css'

interface EditTarget {
  provider: ProviderItem
  model: ProviderModelItem
}

interface RemoveTarget {
  provider: ProviderItem
  model: ProviderModelItem
}

/**
 * 模型管理：打开即拉取全部供应商，并逐个探测补全模型目录。
 * 供应商分组可收起/展开；每个模型可独立启停与配置属性。
 */
export function ModelPanel(): ReactElement {
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [loading, setLoading] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [probes, setProbes] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<EditTarget | null>(null)
  const [pendingRemove, setPendingRemove] = useState<RemoveTarget | null>(null)

  /**
   * 拉取全部供应商并逐个探测上游模型；新模型自动并入目录后回读。
   * 探测失败只在该供应商下就地提示，不影响其他分组。
   */
  const load = useCallback(async () => {
    setLoading(true)
    try {
      let list = (await api.listProviders()).providers
      const outcomes = await Promise.all(
        list.map(async (provider) => {
          try {
            const result = await api.testProvider({ providerId: provider.id })
            if (!result.reachable) {
              return {
                provider,
                discovered: 0,
                added: [] as string[],
                error: result.error ?? '网关不可达',
              }
            }
            return {
              provider,
              discovered: result.models.length,
              added: collectNewModelIds(provider.models, result.models),
              error: null,
            }
          } catch (caught) {
            return { provider, discovered: 0, added: [] as string[], error: describe(caught) }
          }
        }),
      )
      const nextProbes: Record<string, string> = {}
      let changed = false
      for (const outcome of outcomes) {
        if (outcome.error !== null) {
          nextProbes[outcome.provider.id] = `检测失败：${outcome.error}`
          continue
        }
        if (outcome.added.length > 0) {
          await api.updateProvider(outcome.provider.id, {
            models: [
              ...outcome.provider.models.map((item) => buildDraft(item)),
              ...outcome.added.map((model) => newModelDraft(model)),
            ],
          })
          changed = true
        }
        nextProbes[outcome.provider.id] = describeDetectResult(
          outcome.discovered,
          outcome.added.length,
        )
      }
      setProbes(nextProbes)
      if (changed) {
        list = (await api.listProviders()).providers
      }
      setProviders(list)
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const patchModels = async (
    provider: ProviderItem,
    models: readonly ProviderModelDraft[],
  ): Promise<void> => {
    await api.updateProvider(provider.id, { models })
    await load()
  }

  const saveModel = async (target: EditTarget, attributes: ModelAttributes): Promise<void> => {
    await patchModels(
      target.provider,
      target.provider.models.map((item) =>
        item.model === target.model.model ? buildDraft(item, attributes) : buildDraft(item),
      ),
    )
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
    // 停用默认模型时把默认位让给仍启用的模型，避免会话回落到停用项。
    let nextDefault = provider.model
    if (!enabled && provider.model === model.model) {
      const fallback = provider.models.find((item) => item.model !== model.model && item.enabled)
      if (fallback === undefined) {
        toast.error('至少需要保留一个启用的模型')
        return
      }
      nextDefault = fallback.model
    }
    try {
      await api.updateProvider(provider.id, {
        models: provider.models.map((item) =>
          buildDraft(item, item.model === model.model ? { enabled } : {}),
        ),
        ...(nextDefault === provider.model ? {} : { model: nextDefault }),
      })
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const toggleCollapsed = (providerId: string): void => {
    setCollapsed((current) => ({ ...current, [providerId]: !current[providerId] }))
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
          {providers.map((provider) => {
            const isCollapsed = collapsed[provider.id] === true
            return (
              <Card key={provider.id} className={styles.card}>
                <CardContent className={styles.cardBody}>
                  <div className={styles.providerHead}>
                    <button
                      type="button"
                      className={styles.collapseButton}
                      aria-expanded={!isCollapsed}
                      aria-label={`${isCollapsed ? '展开' : '收起'} ${provider.label}`}
                      onClick={() => toggleCollapsed(provider.id)}
                    >
                      <ChevronDown
                        className={cx(styles.chevron, isCollapsed && styles.chevronCollapsed)}
                      />
                      <span className={styles.providerName}>{provider.label}</span>
                    </button>
                    {provider.isDefault && <Badge>默认供应商</Badge>}
                    {!provider.enabled && <Badge variant="outline">已停用</Badge>}
                    <span className={styles.providerMeta}>
                      {provider.models.length === 0
                        ? '未配置模型'
                        : `${String(provider.models.length)} 个模型`}
                    </span>
                  </div>
                  {probes[provider.id] !== undefined && (
                    <div className={styles.probeText} title={probes[provider.id]}>
                      {probes[provider.id]}
                    </div>
                  )}
                  {isCollapsed ? (
                    <div className={styles.muted}>已收起，展开后管理该供应商的模型。</div>
                  ) : provider.models.length === 0 ? (
                    <div className={styles.muted}>
                      该供应商没有模型目录，可在“供应商”中检测模型后自动写入。
                    </div>
                  ) : (
                    <div className={styles.table}>
                      {provider.models.map((model) => {
                        const isDefault = provider.model === model.model
                        const context = formatContextWindow(
                          model.contextWindow ?? provider.contextWindow,
                        )
                        const maxOutput = formatContextWindow(model.maxOutput ?? provider.maxOutput)
                        return (
                          <div key={model.id} className={styles.tableRow}>
                            <div className={styles.modelCell}>
                              <div className={styles.modelTitle}>
                                <span className={styles.modelName}>{model.model}</span>
                                {isDefault && <Badge variant="secondary">默认</Badge>}
                              </div>
                              <div className={styles.modelMeta}>
                                <span>上下文 {context === '' ? '继承' : context}</span>
                                <span>输出 {maxOutput === '' ? '继承' : maxOutput}</span>
                                <span>输入 {formatModelPrice(model.inputPrice)}</span>
                                <span>输出 {formatModelPrice(model.outputPrice)}</span>
                                <span className={styles.modalities}>
                                  {model.modalities.map((modality) => (
                                    <span key={modality} className={styles.modalityTag}>
                                      {modalityLabel(modality)}
                                    </span>
                                  ))}
                                </span>
                              </div>
                            </div>
                            <div className={styles.rowControls}>
                              <Switch
                                checked={model.enabled}
                                aria-label={`${model.enabled ? '停用' : '启用'} ${model.model}`}
                                onCheckedChange={(enabled) =>
                                  void toggleEnabled(provider, model, enabled)
                                }
                              />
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
                                size="sm"
                                aria-label={`编辑 ${model.model}`}
                                onClick={() => setEditing({ provider, model })}
                              >
                                <Settings2 />
                                属性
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
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {loading && providers.length === 0 && (
        <div className={styles.loading}>
          <Spinner />
        </div>
      )}

      <ModelEditDialog
        target={
          editing === null ? null : { providerLabel: editing.provider.label, model: editing.model }
        }
        onClose={() => setEditing(null)}
        onSubmit={(target, attributes) => {
          const provider = editing?.provider
          if (provider === undefined) return Promise.resolve()
          return saveModel({ provider, model: target.model }, attributes)
        }}
      />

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

/** 探测新增的模型统一按启用、纯文本、无容量与价格初始化。 */
function newModelDraft(model: string): ProviderModelDraft {
  return {
    model,
    contextWindow: null,
    maxOutput: null,
    inputPrice: null,
    outputPrice: null,
    enabled: true,
    modalities: ['text'],
  }
}
