/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Pencil, Plus, Radar, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { ConfirmDialog } from '@/widgets/ui/confirm-dialog'
import { Dialog } from '@/widgets/ui/dialog'
import { Spinner } from '@/widgets/ui/spinner'
import { Switch } from '@/widgets/ui/switch'
import { api } from '../../../../widgets/api/api'
import type {
  ProviderDraft,
  ProviderItem,
  ProviderKindMeta,
  VendorEntry,
} from '../../../../widgets/api/interface/providers'
import type { ProviderFormValues, ProviderModelFormItem } from '../../interface/types'
import { kindMetaOf, wireLabel } from '../../lib/provider-kind'
import {
  collectNewModelIds,
  describeDetectResult,
  parseCompatJson,
} from '../../lib/provider-models'
import { describe } from '../../../../widgets/lib/describe-error'
import { useProviders } from '../../module/data/provider-store'
import styles from './ProviderPanel.module.css'
import { ProviderEditor } from './ProviderEditor'

/** 列表页单个供应商的探测状态，键为供应商 id。 */
type ProbeState = { status: 'testing' | 'ok' | 'error'; text: string }

const EMPTY_PROVIDER: ProviderFormValues = {
  kind: 'openai',
  label: '',
  baseUrl: '',
  model: '',
  apiKey: '',
  apiKeyEnv: '',
  compatText: '',
  models: [],
  vendorId: null,
  isDefault: false,
  enabled: true,
}

/** 模型供应商：列表、启停、默认与编辑弹窗。 */
export function ProviderPanel(): ReactElement {
  const { providers, refresh } = useProviders()
  const [kinds, setKinds] = useState<ProviderKindMeta[] | null>(null)
  const [vendors, setVendors] = useState<VendorEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<ProviderItem | null | undefined>(undefined)
  const [form, setForm] = useState<ProviderFormValues>(EMPTY_PROVIDER)
  const [clearKey, setClearKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [detectMessage, setDetectMessage] = useState<string | null>(null)
  const [detectError, setDetectError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ProviderItem | null>(null)
  const [probe, setProbe] = useState<Record<string, ProbeState>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [, kindResult, vendorResult] = await Promise.all([
        refresh(),
        api.listKinds().catch(() => null),
        api.listVendors().catch(() => null),
      ])
      if (kindResult !== null) setKinds(kindResult.kinds)
      if (vendorResult !== null) setVendors(vendorResult.vendors)
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [refresh])

  useEffect(() => {
    void load()
  }, [load])

  const openEditor = (provider: ProviderItem | null): void => {
    setEditing(provider)
    setError(null)
    setDetectMessage(null)
    setDetectError(null)
    setClearKey(false)
    setForm(
      provider === null
        ? { ...EMPTY_PROVIDER, isDefault: providers.length === 0 }
        : {
            kind: provider.kind,
            label: provider.label,
            baseUrl: provider.baseUrl ?? '',
            model: provider.model ?? '',
            apiKey: '',
            apiKeyEnv: provider.apiKeyEnv ?? '',
            compatText: provider.compat === null ? '' : JSON.stringify(provider.compat, null, 2),
            models: provider.models.map((item) => ({
              model: item.model,
              contextWindow: item.contextWindow,
              maxOutput: item.maxOutput,
              inputPrice: item.inputPrice,
              outputPrice: item.outputPrice,
              enabled: item.enabled,
              modalities: [...item.modalities],
            })),
            vendorId: provider.vendorId,
            isDefault: provider.isDefault,
            enabled: provider.enabled,
          },
    )
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (form.label.trim() === '') {
      setError('请输入名称')
      return
    }
    const parsed = parseCompatJson(form.compatText)
    if (parsed.error !== undefined) {
      setError(parsed.error)
      return
    }
    const draft: ProviderDraft = {
      kind: form.kind,
      label: form.label.trim(),
      baseUrl: form.baseUrl.trim() === '' ? null : form.baseUrl.trim(),
      model: form.model.trim() === '' ? null : form.model.trim(),
      apiKey: clearKey ? null : form.apiKey === '' ? undefined : form.apiKey,
      apiKeyEnv: form.apiKeyEnv.trim() === '' ? null : form.apiKeyEnv.trim(),
      compat: parsed.compat,
      vendorId: form.vendorId,
      models: form.models,
      isDefault: form.isDefault,
      enabled: form.enabled,
    }
    setSaving(true)
    setError(null)
    try {
      if (editing === null || editing === undefined) {
        await api.createProvider(draft)
      } else {
        await api.updateProvider(editing.id, draft)
      }
      toast.success('供应商已保存')
      setEditing(undefined)
      await load()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  /**
   * 用当前表单连接信息探测可用模型，并合并进供应商目录。
   * 已存在的模型保留容量/价格/启停配置，新模型按启用与纯文本初始化。
   */
  const detectModels = async (): Promise<void> => {
    setDetecting(true)
    setDetectError(null)
    setDetectMessage(null)
    try {
      const result = await api.testProvider({
        kind: form.kind,
        baseUrl: form.baseUrl.trim() === '' ? null : form.baseUrl.trim(),
        apiKey: form.apiKey === '' ? undefined : form.apiKey,
        providerId: editing === null || editing === undefined ? null : editing.id,
      })
      if (!result.reachable) {
        setDetectError(result.error ?? '网关不可达，请检查地址与密钥')
        return
      }
      const fresh = collectNewModelIds(form.models, result.models)
      setForm((current) => ({
        ...current,
        models: [
          ...current.models,
          ...fresh.map((model): ProviderModelFormItem => ({
            model,
            contextWindow: null,
            maxOutput: null,
            inputPrice: null,
            outputPrice: null,
            enabled: true,
            modalities: ['text'],
          })),
        ],
        model:
          current.model.trim() === '' && result.models.length > 0
            ? (result.models[0] ?? current.model)
            : current.model,
      }))
      setDetectMessage(describeDetectResult(result.models.length, fresh.length))
    } catch (caught) {
      setDetectError(describe(caught))
    } finally {
      setDetecting(false)
    }
  }

  /**
   * 列表页探测：调用已保存的连接信息检测可用模型，并把新模型补进目录。
   * 结果就地显示在检测按钮旁，失败的供应商不会阻塞其他项。
   */
  const probeProvider = async (provider: ProviderItem): Promise<void> => {
    setProbe((current) => ({ ...current, [provider.id]: { status: 'testing', text: '检测中…' } }))
    try {
      const result = await api.testProvider({ providerId: provider.id })
      if (!result.reachable) {
        setProbe((current) => ({
          ...current,
          [provider.id]: { status: 'error', text: result.error ?? '网关不可达' },
        }))
        return
      }
      const fresh = collectNewModelIds(provider.models, result.models)
      if (fresh.length > 0) {
        await api.updateProvider(provider.id, {
          models: [
            ...provider.models.map((item) => ({
              model: item.model,
              contextWindow: item.contextWindow,
              maxOutput: item.maxOutput,
              inputPrice: item.inputPrice,
              outputPrice: item.outputPrice,
              enabled: item.enabled,
              modalities: [...item.modalities],
            })),
            ...fresh.map((model) => ({
              model,
              contextWindow: null,
              maxOutput: null,
              inputPrice: null,
              outputPrice: null,
              enabled: true,
              modalities: ['text'] as const,
            })),
          ],
        })
        await load()
      }
      setProbe((current) => ({
        ...current,
        [provider.id]: {
          status: 'ok',
          text: describeDetectResult(result.models.length, fresh.length),
        },
      }))
    } catch (caught) {
      setProbe((current) => ({
        ...current,
        [provider.id]: { status: 'error', text: describe(caught) },
      }))
    }
  }

  const toggle = async (provider: ProviderItem, enabled: boolean): Promise<void> => {
    try {
      await api.updateProvider(provider.id, { enabled })
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const makeDefault = async (provider: ProviderItem): Promise<void> => {
    try {
      await api.updateProvider(provider.id, { isDefault: true, enabled: true })
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const remove = async (provider: ProviderItem): Promise<void> => {
    try {
      await api.deleteProvider(provider.id)
      toast.success('供应商已删除')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setPendingDelete(null)
    }
  }

  /**
   * 应用厂商预设：一键填入类型、地址、模型目录（含容量）与环境变量提示。
   * 名称与密钥保留用户输入；已填内容不覆盖，只补空位。
   */
  const applyVendor = (vendorId: string | null): void => {
    if (vendorId === null) {
      setForm((current) => ({ ...current, vendorId: null }))
      return
    }
    const vendor = vendors?.find((item) => item.id === vendorId)
    if (vendor === undefined) {
      return
    }
    setForm((current) => ({
      ...current,
      kind: vendor.kind,
      vendorId: vendor.id,
      baseUrl:
        current.baseUrl.trim() === '' && vendor.baseURL !== null ? vendor.baseURL : current.baseUrl,
      apiKeyEnv:
        current.apiKeyEnv.trim() === '' && vendor.keyEnvHint !== null
          ? vendor.keyEnvHint
          : current.apiKeyEnv,
      label: current.label.trim() === '' ? vendor.label : current.label,
      model:
        current.model.trim() === '' && vendor.models.length > 0 && vendor.models[0] !== undefined
          ? vendor.models[0].id
          : current.model,
      models:
        current.models.length === 0
          ? vendor.models.map((item) => ({
              model: item.id,
              contextWindow: item.contextWindow,
              maxOutput: item.maxOutput,
              inputPrice: item.inputPrice ?? null,
              outputPrice: item.outputPrice ?? null,
              enabled: true,
              modalities: ['text'] as const,
            }))
          : current.models,
    }))
  }

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <div className={styles.title}>模型供应商</div>
          <div className={styles.hint}>
            对接 OpenAI 兼容网关与 Anthropic 原生接口；密钥只写不读，默认供应商会用于新会话。
          </div>
        </div>
        <Button onClick={() => openEditor(null)}>
          <Plus />
          添加
        </Button>
      </div>

      {providers.length === 0 ? (
        <div className={styles.empty}>还没有供应商，默认使用 Server 环境变量中的模型路由。</div>
      ) : (
        <div className={styles.stack}>
          {providers.map((provider) => (
            <Card key={provider.id} className={styles.card}>
              <CardContent className={styles.cardBody}>
                <div className={styles.row}>
                  <span className={styles.providerName}>{provider.label}</span>
                  <Badge variant="secondary">{kindMetaOf(kinds, provider.kind).label}</Badge>
                  <Badge variant="outline">
                    {wireLabel(kindMetaOf(kinds, provider.kind).wire)}
                  </Badge>
                  {provider.isDefault && <Badge>默认</Badge>}
                  {!provider.enabled && <Badge variant="outline">已停用</Badge>}
                  <div className={styles.rowActions}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={styles.defaultButton}
                      disabled={provider.isDefault}
                      title={provider.isDefault ? '当前默认供应商' : '设为默认供应商'}
                      onClick={() => void makeDefault(provider)}
                    >
                      {provider.isDefault ? '已默认' : '设为默认'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={styles.iconButton}
                      aria-label="编辑供应商"
                      onClick={() => openEditor(provider)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`${styles.iconButton} ${styles.danger}`}
                      aria-label="删除供应商"
                      onClick={() => setPendingDelete(provider)}
                    >
                      <Trash2 />
                    </Button>
                    <Switch
                      checked={provider.enabled}
                      onCheckedChange={(checked) => void toggle(provider, checked)}
                      aria-label="启用供应商"
                    />
                  </div>
                </div>
                <div className={styles.meta}>
                  <span>
                    模型：
                    {provider.models.length === 0 ? '未建' : `${String(provider.models.length)} 个`}
                  </span>
                  <span>密钥：{provider.hasApiKey ? '已保存' : '未设置'}</span>
                </div>
                {provider.baseUrl !== null && (
                  <div className={styles.baseUrl}>{provider.baseUrl}</div>
                )}
                <div className={styles.probeRow}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={styles.probeButton}
                    disabled={probe[provider.id]?.status === 'testing'}
                    onClick={() => void probeProvider(provider)}
                  >
                    <Radar />
                    {probe[provider.id]?.status === 'testing' ? '检测中…' : '检测'}
                  </Button>
                  {probe[provider.id] !== undefined && (
                    <span
                      className={
                        probe[provider.id]?.status === 'error'
                          ? styles.probeError
                          : styles.probeResult
                      }
                      title={probe[provider.id]?.text}
                    >
                      {probe[provider.id]?.text}
                    </span>
                  )}
                </div>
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
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      >
        <ProviderEditor
          form={form}
          onForm={setForm}
          kinds={kinds}
          vendors={vendors}
          editing={editing === undefined ? null : editing}
          clearKey={clearKey}
          onClearKeyChange={setClearKey}
          onVendorChange={applyVendor}
          detecting={detecting}
          detectMessage={detectMessage}
          detectError={detectError}
          onDetect={() => void detectModels()}
          saving={saving}
          error={error}
          onSubmit={(event) => void submit(event)}
          onCancel={() => setEditing(undefined)}
        />
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="删除该供应商？"
        description="删除后将回退到环境变量中的模型路由。"
        confirmText="删除"
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (pendingDelete !== null) void remove(pendingDelete)
        }}
      />
    </div>
  )
}
