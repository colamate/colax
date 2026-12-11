/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useState, type FormEvent, type ReactElement } from 'react'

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
import { cx } from '@/widgets/lib/cx'
import type {
  ProviderItem,
  ProviderKindMeta,
  VendorEntry,
} from '../../../../widgets/api/interface/providers'
import type { ProviderFormValues } from '../../interface/types'
import { kindMetaOf, FALLBACK_KINDS } from '../../lib/provider-kind'
import styles from './ProviderPanel.module.css'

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
  detecting: boolean
  detectMessage: string | null
  detectError: string | null
  onDetect: () => void
  saving: boolean
  error: string | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

/**
 * 供应商编辑表单：必填连接信息与选填路由配置分区展示。
 * 模型目录、容量、优先级与推理开关统一移到“模型管理”，这里只保留检测入口。
 */
export function ProviderEditor(props: ProviderEditorProps): ReactElement {
  const { form, onForm } = props
  const formMeta = kindMetaOf(props.kinds, form.kind)
  const [mode, setMode] = useState<'vendor' | 'manual'>('vendor')
  const set = (patch: Partial<ProviderFormValues>): void =>
    onForm((current) => ({ ...current, ...patch }))

  // 打开编辑器时按来源定位默认页签：编辑预设供应商进“厂商预设”，手填进“第三方”。
  useEffect(() => {
    setMode(props.editing === null || props.editing.vendorId !== null ? 'vendor' : 'manual')
  }, [props.editing])

  const switchMode = (next: 'vendor' | 'manual'): void => {
    setMode(next)
    if (next === 'manual') {
      props.onVendorChange(null)
    }
  }

  return (
    <DialogContent className={styles.formContent}>
      <DialogHeader className={styles.formHeader}>
        <DialogTitle>{props.editing === null ? '添加供应商' : '编辑供应商'}</DialogTitle>
        <DialogDescription>密钥只写存储，保存后不会再显示。</DialogDescription>
      </DialogHeader>
      <form className={styles.form} onSubmit={props.onSubmit}>
        <div className={styles.formScroll}>
          <div className={styles.modeTabs} role="tablist" aria-label="供应商配置方式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'vendor'}
              className={cx(styles.modeTab, mode === 'vendor' && styles.modeTabActive)}
              onClick={() => switchMode('vendor')}
            >
              厂商预设
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manual'}
              className={cx(styles.modeTab, mode === 'manual' && styles.modeTabActive)}
              onClick={() => switchMode('manual')}
            >
              第三方
            </button>
          </div>

          <fieldset className={styles.fence}>
            <legend className={styles.legend}>必填</legend>
            <div className={styles.fenceBody}>
              {mode === 'vendor' && props.vendors !== null && props.vendors.length > 0 && (
                <div className={styles.field}>
                  <Label>厂商预设</Label>
                  <Select
                    value={form.vendorId ?? ''}
                    onValueChange={(value: string) =>
                      props.onVendorChange(value === '' ? null : value)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择厂商预设" />
                    </SelectTrigger>
                    <SelectContent>
                      {props.vendors.map((vendor) => (
                        <SelectItem key={vendor.id} value={vendor.id}>
                          {vendor.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className={styles.hint}>
                    {form.vendorId === null || form.vendorId === undefined
                      ? '选择厂商后自动填入类型、地址、密钥变量与模型目录。'
                      : (props.vendors.find((item) => item.id === form.vendorId)?.hint ??
                        '厂商预设会自动填入类型、地址与旗舰模型。')}
                  </div>
                </div>
              )}

              {mode === 'manual' && (
                <div className={styles.hint}>
                  第三方 / 自建网关：填写连接与密钥后，用底部“检测模型”拉取可用模型。
                </div>
              )}

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <Label htmlFor="provider-label">
                    名称<span className={styles.required}>*</span>
                  </Label>
                  <Input
                    id="provider-label"
                    value={form.label}
                    onChange={(event) => set({ label: event.target.value })}
                    placeholder="例如：DeepSeek 官方"
                    maxLength={128}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <Label>
                    类型<span className={styles.required}>*</span>
                  </Label>
                  <Select
                    value={form.kind}
                    onValueChange={(kind: ProviderItem['kind']) => set({ kind })}
                  >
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
                <Label htmlFor="provider-base">
                  Base URL<span className={styles.required}>*</span>
                </Label>
                <Input
                  id="provider-base"
                  value={form.baseUrl}
                  onChange={(event) => set({ baseUrl: event.target.value })}
                  placeholder={formMeta.defaultBaseUrl ?? 'https://gateway.example/v1'}
                  maxLength={512}
                />
              </div>

              <div className={styles.field}>
                <Label htmlFor="provider-key">
                  API 密钥<span className={styles.required}>*</span>
                </Label>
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
          </fieldset>

          <fieldset className={styles.fence}>
            <legend className={styles.legend}>选填</legend>
            <div className={styles.fenceBody}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <Label htmlFor="provider-model">默认模型</Label>
                  <Input
                    id="provider-model"
                    value={form.model}
                    onChange={(event) => set({ model: event.target.value })}
                    placeholder={formMeta.defaultModel ?? '检测模型后自动取首个'}
                    maxLength={128}
                  />
                </div>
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
                <div className={styles.hint}>
                  网关通但请求被拒时再填：只认
                  maxTokensField、supportsDeveloperRole、thinkingFormat。
                </div>
              </div>

              <div className={styles.switchGroup}>
                <SwitchRow
                  label="设为默认"
                  hint="同一时间只会有一个默认供应商。"
                  checked={form.isDefault}
                  onChange={(isDefault) => set({ isDefault })}
                />
                <SwitchRow
                  label="启用"
                  checked={form.enabled}
                  onChange={(enabled) => set({ enabled })}
                />
              </div>
            </div>
          </fieldset>

          {props.detectMessage !== null && (
            <div className={styles.detectOk}>{props.detectMessage}</div>
          )}
          {props.detectError !== null && <div className={styles.error}>{props.detectError}</div>}
          {props.error !== null && <div className={styles.error}>{props.error}</div>}
        </div>

        <DialogFooter className={styles.formFooter}>
          <Button
            type="button"
            variant="outline"
            className={styles.detectButton}
            disabled={props.detecting || props.saving}
            onClick={props.onDetect}
          >
            {props.detecting ? '检测中…' : '检测模型'}
          </Button>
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
