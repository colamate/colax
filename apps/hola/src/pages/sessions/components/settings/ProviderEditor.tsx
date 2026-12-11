/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FormEvent, ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import {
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
import { Switch } from '@/widgets/ui/switch'
import type {
  ProviderItem,
  ProviderKindMeta,
  VendorEntry,
} from '../../../../widgets/api/interface/providers'
import type { ProviderFormValues } from '../../interface/types'
import { kindMetaOf, FALLBACK_KINDS } from '../../lib/provider-kind'
import { parseOptionalInt } from '../../lib/provider-models'
import styles from './ProviderPanel.module.css'
import { ProviderModelDirectory } from './ProviderModelDirectory'

interface ProviderEditorProps {
  form: ProviderFormValues
  onForm: React.Dispatch<React.SetStateAction<ProviderFormValues>>
  kinds: ProviderKindMeta[] | null
  vendors: VendorEntry[] | null
  /** null 表示新建，非 null 表示编辑已有供应商。 */
  editing: ProviderItem | null
  clearKey: boolean
  onClearKeyChange: (value: boolean) => void
  onVendorChange: (vendorId: string | null) => void
  saving: boolean
  error: string | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

/**
 * 供应商编辑表单：类型、连接、密钥、环境后备、compat、模型目录与开关。
 * 纯展示组件，校验与落库由外壳的 `onSubmit` 负责。
 */
export function ProviderEditor(props: ProviderEditorProps): ReactElement {
  const { form, onForm } = props
  const formMeta = kindMetaOf(props.kinds, form.kind)
  const set = (patch: Partial<ProviderFormValues>): void =>
    onForm((current) => ({ ...current, ...patch }))

  return (
    <DialogContent className={styles.formContent}>
      <DialogHeader>
        <DialogTitle>{props.editing === null ? '添加供应商' : '编辑供应商'}</DialogTitle>
        <DialogDescription>密钥只写存储，保存后不会再显示。</DialogDescription>
      </DialogHeader>
      <form className={styles.form} onSubmit={props.onSubmit}>
        {props.vendors !== null && props.vendors.length > 0 && (
          <div className={styles.field}>
            <Label>厂商预设</Label>
            <Select
              value={form.vendorId ?? 'manual'}
              onValueChange={(value: string) =>
                props.onVendorChange(value === 'manual' ? null : value)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">手动填写（第三方 / 自建网关）</SelectItem>
                {props.vendors.map((vendor) => (
                  <SelectItem key={vendor.id} value={vendor.id}>
                    {vendor.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className={styles.hint}>
              {form.vendorId === null || form.vendorId === undefined
                ? '按 OpenAI 兼容接口手动填写，下方可用探测拉取模型。'
                : (props.vendors.find((item) => item.id === form.vendorId)?.hint ??
                  '厂商预设会自动填入类型、地址与旗舰模型。')}
            </div>
          </div>
        )}
        <div className={styles.grid2}>
          <div className={styles.field}>
            <Label htmlFor="provider-label">名称</Label>
            <Input
              id="provider-label"
              value={form.label}
              onChange={(event) => set({ label: event.target.value })}
              placeholder="例如：DeepSeek 官方"
              maxLength={128}
            />
          </div>
          <div className={styles.field}>
            <Label>类型</Label>
            <Select value={form.kind} onValueChange={(kind: ProviderItem['kind']) => set({ kind })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(props.kinds ?? FALLBACK_KINDS).map((option) => (
                  <SelectItem key={option.kind} value={option.kind}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className={styles.hint}>{formMeta.hint}</div>
          </div>
        </div>

        <div className={styles.field}>
          <Label htmlFor="provider-base">Base URL</Label>
          <Input
            id="provider-base"
            value={form.baseUrl}
            onChange={(event) => set({ baseUrl: event.target.value })}
            placeholder={formMeta.defaultBaseUrl ?? 'https://gateway.example/v1'}
            maxLength={512}
          />
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <Label htmlFor="provider-model">默认模型</Label>
            <Input
              id="provider-model"
              value={form.model}
              onChange={(event) => set({ model: event.target.value })}
              placeholder={formMeta.defaultModel ?? '先在下方目录添加模型'}
              maxLength={128}
            />
          </div>
          <div className={styles.field}>
            <Label htmlFor="provider-key">API 密钥</Label>
            <PasswordInput
              id="provider-key"
              value={form.apiKey}
              onChange={(event) => set({ apiKey: event.target.value })}
              placeholder="sk-..."
              autoComplete="new-password"
            />
            {props.editing !== null && props.editing.hasApiKey && !props.clearKey && (
              <div className={styles.hint}>
                已保存（只写不读）。
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => props.onClearKeyChange(true)}
                >
                  清除密钥
                </button>
              </div>
            )}
            {props.clearKey && (
              <div className={styles.hint}>
                将清除已存密钥，改用环境变量或禁用该供应商。
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => props.onClearKeyChange(false)}
                >
                  撤销
                </button>
              </div>
            )}
          </div>
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <Label htmlFor="provider-env">环境变量（无密钥时后备）</Label>
            <Input
              id="provider-env"
              value={form.apiKeyEnv}
              onChange={(event) => set({ apiKeyEnv: event.target.value })}
              placeholder="OPENAI_API_KEY"
              maxLength={128}
            />
          </div>
          <div className={styles.field}>
            <Label htmlFor="provider-compat">接线兼容（JSON，可空）</Label>
            <Input
              id="provider-compat"
              value={form.compatText}
              onChange={(event) => set({ compatText: event.target.value })}
              placeholder='{"maxTokensField": "max_tokens"}'
              maxLength={512}
            />
          </div>
        </div>
        <div className={styles.hint}>
          网关通但请求被拒时再填：只认 maxTokensField、supportsDeveloperRole、thinkingFormat。
        </div>

        <div className={styles.field}>
          <Label>模型目录</Label>
          <ProviderModelDirectory
            kind={form.kind}
            baseUrl={form.baseUrl}
            apiKey={form.apiKey}
            providerId={props.editing === null ? null : props.editing.id}
            models={form.models}
            onChange={(models) => set({ models })}
            fallbackContext={parseOptionalInt(form.contextWindow)}
          />
        </div>

        <div className={styles.grid3}>
          <NumberField
            label="上下文长度"
            value={form.contextWindow}
            onChange={(contextWindow) => set({ contextWindow })}
          />
          <NumberField
            label="最大输出"
            value={form.maxOutput}
            onChange={(maxOutput) => set({ maxOutput })}
          />
          <NumberField
            label="优先级"
            value={form.priority}
            onChange={(priority) => set({ priority })}
            allowNegative
          />
        </div>

        <div className={styles.switchGroup}>
          <SwitchRow
            label="开启推理"
            hint="模型支持 low / medium / high 推理档位时打开。"
            checked={form.reasoning}
            onChange={(reasoning) => set({ reasoning })}
          />
          <SwitchRow
            label="设为默认"
            hint="同一时间只会有一个默认供应商。"
            checked={form.isDefault}
            onChange={(isDefault) => set({ isDefault })}
          />
          <SwitchRow label="启用" checked={form.enabled} onChange={(enabled) => set({ enabled })} />
        </div>

        {props.error !== null && <div className={styles.error}>{props.error}</div>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onCancel}>
            取消
          </Button>
          <Button type="submit" disabled={props.saving}>
            {props.saving ? '保存中…' : '保存'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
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
