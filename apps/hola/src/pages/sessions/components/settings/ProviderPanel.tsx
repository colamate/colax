/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Pencil, Plus, Trash2 } from 'lucide-react'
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
import { PasswordInput } from '@/widgets/ui/password-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/widgets/ui/select'
import { Spinner } from '@/widgets/ui/spinner'
import { Switch } from '@/widgets/ui/switch'
import { api } from '../../../../widgets/api/api'
import type {
  ProviderDraft,
  ProviderItem,
  ProviderKindMeta,
} from '../../../../widgets/api/interface/providers'
import type { ProviderFormValues } from '../../interface/types'
import { kindMetaOf, wireLabel, FALLBACK_KINDS } from '../../lib/provider-kind'
import { describe } from '../../../../widgets/lib/describe-error'
import styles from './ProviderPanel.module.css'
import { ProviderConnectionTest } from './ProviderConnectionTest'

const EMPTY_PROVIDER: ProviderFormValues = {
  kind: 'openai',
  label: '',
  baseUrl: '',
  model: '',
  apiKey: '',
  contextWindow: '131072',
  maxOutput: '8192',
  reasoning: false,
  priority: '0',
  isDefault: false,
  enabled: true,
}

/** 模型供应商：列表、启停、默认与编辑弹窗。 */
export function ProviderPanel(): ReactElement {
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [kinds, setKinds] = useState<ProviderKindMeta[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<ProviderItem | null | undefined>(undefined)
  const [form, setForm] = useState<ProviderFormValues>(EMPTY_PROVIDER)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ProviderItem | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [providerResult, kindResult] = await Promise.all([
        api.listProviders(),
        api.listKinds().catch(() => null),
      ])
      setProviders(providerResult.providers)
      if (kindResult !== null) setKinds(kindResult.kinds)
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openEditor = (provider: ProviderItem | null): void => {
    setEditing(provider)
    setError(null)
    setForm(
      provider === null
        ? { ...EMPTY_PROVIDER, isDefault: providers.length === 0 }
        : {
            kind: provider.kind,
            label: provider.label,
            baseUrl: provider.baseUrl ?? '',
            model: provider.model ?? '',
            apiKey: '',
            contextWindow: provider.contextWindow === null ? '' : String(provider.contextWindow),
            maxOutput: provider.maxOutput === null ? '' : String(provider.maxOutput),
            reasoning: provider.reasoning,
            priority: String(provider.priority),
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
    const draft: ProviderDraft = {
      kind: form.kind,
      label: form.label.trim(),
      baseUrl: form.baseUrl.trim() === '' ? null : form.baseUrl.trim(),
      model: form.model.trim() === '' ? null : form.model.trim(),
      apiKey: form.apiKey === '' ? undefined : form.apiKey,
      contextWindow: parseOptionalNumber(form.contextWindow),
      maxOutput: parseOptionalNumber(form.maxOutput),
      reasoning: form.reasoning,
      priority: Number.parseInt(form.priority, 10) || 0,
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

  const formMeta = kindMetaOf(kinds, form.kind)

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
                    {!provider.isDefault && (
                      <Button variant="ghost" size="sm" onClick={() => void makeDefault(provider)}>
                        设为默认
                      </Button>
                    )}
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
                  <span>模型：{provider.model ?? '跟随环境默认'}</span>
                  <span>上下文：{provider.contextWindow ?? '继承'}</span>
                  <span>最大输出：{provider.maxOutput ?? '继承'}</span>
                  <span>推理：{provider.reasoning ? '已开启' : '关闭'}</span>
                  <span>优先级：{provider.priority}</span>
                  <span>密钥：{provider.hasApiKey ? '已保存' : '未设置'}</span>
                </div>
                {provider.baseUrl !== null && (
                  <div className={styles.baseUrl}>{provider.baseUrl}</div>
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
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      >
        <DialogContent className={styles.formContent}>
          <DialogHeader>
            <DialogTitle>
              {editing === null || editing === undefined ? '添加供应商' : '编辑供应商'}
            </DialogTitle>
            <DialogDescription>密钥只写存储，保存后不会再显示。</DialogDescription>
          </DialogHeader>
          <form className={styles.form} onSubmit={(event) => void submit(event)}>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <Label htmlFor="provider-label">名称</Label>
                <Input
                  id="provider-label"
                  value={form.label}
                  onChange={(event) => setForm({ ...form, label: event.target.value })}
                  placeholder="例如：DeepSeek 官方"
                  maxLength={128}
                />
              </div>
              <div className={styles.field}>
                <Label>类型</Label>
                <Select
                  value={form.kind}
                  onValueChange={(kind: ProviderItem['kind']) => setForm({ ...form, kind })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(kinds ?? FALLBACK_KINDS).map((option) => (
                      <SelectItem key={option.kind} value={option.kind}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className={styles.hint}>{kindMetaOf(kinds, form.kind).hint}</div>
              </div>
            </div>

            <div className={styles.field}>
              <Label htmlFor="provider-base">Base URL</Label>
              <Input
                id="provider-base"
                value={form.baseUrl}
                onChange={(event) => setForm({ ...form, baseUrl: event.target.value })}
                placeholder={formMeta.defaultBaseUrl ?? 'https://gateway.example/v1'}
                maxLength={512}
              />
            </div>

            <div className={styles.grid2}>
              <div className={styles.field}>
                <Label htmlFor="provider-model">模型</Label>
                <Input
                  id="provider-model"
                  value={form.model}
                  onChange={(event) => setForm({ ...form, model: event.target.value })}
                  placeholder={formMeta.defaultModel ?? '从下方测试连接拉取后点选填入'}
                  maxLength={128}
                />
              </div>
              <div className={styles.field}>
                <Label htmlFor="provider-key">API 密钥</Label>
                <PasswordInput
                  id="provider-key"
                  value={form.apiKey}
                  onChange={(event) => setForm({ ...form, apiKey: event.target.value })}
                  placeholder="sk-..."
                  autoComplete="new-password"
                />
              </div>
            </div>

            <ProviderConnectionTest
              kind={form.kind}
              baseUrl={form.baseUrl}
              apiKey={form.apiKey}
              providerId={editing === null || editing === undefined ? null : editing.id}
              onPickModel={(model) => setForm((current) => ({ ...current, model }))}
            />

            <div className={styles.grid3}>
              <NumberField
                label="上下文长度"
                value={form.contextWindow}
                onChange={(contextWindow) => setForm({ ...form, contextWindow })}
              />
              <NumberField
                label="最大输出"
                value={form.maxOutput}
                onChange={(maxOutput) => setForm({ ...form, maxOutput })}
              />
              <NumberField
                label="优先级"
                value={form.priority}
                onChange={(priority) => setForm({ ...form, priority })}
                allowNegative
              />
            </div>

            <div className={styles.switchGroup}>
              <SwitchRow
                label="开启推理"
                hint="模型支持 low / medium / high 推理档位时打开。"
                checked={form.reasoning}
                onChange={(reasoning) => setForm({ ...form, reasoning })}
              />
              <SwitchRow
                label="设为默认"
                hint="同一时间只会有一个默认供应商。"
                checked={form.isDefault}
                onChange={(isDefault) => setForm({ ...form, isDefault })}
              />
              <SwitchRow
                label="启用"
                checked={form.enabled}
                onChange={(enabled) => setForm({ ...form, enabled })}
              />
            </div>

            {error !== null && <div className={styles.error}>{error}</div>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>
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

function NumberField(props: {
  label: string
  value: string
  onChange: (value: string) => void
  allowNegative?: boolean
}): ReactElement {
  return (
    <div className={styles.field}>
      <Label>{props.label}</Label>
      <Input
        type="number"
        inputMode="numeric"
        min={props.allowNegative === true ? -100 : 1}
        max={props.allowNegative === true ? 100 : 10_000_000}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  )
}

function SwitchRow(props: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}): ReactElement {
  return (
    <div className={styles.switchRow}>
      <div>
        <div className={styles.switchText}>{props.label}</div>
        {props.hint !== undefined && <div className={styles.switchHint}>{props.hint}</div>}
      </div>
      <Switch checked={props.checked} onCheckedChange={props.onChange} />
    </div>
  )
}

function parseOptionalNumber(value: string): number | null {
  if (value.trim() === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
