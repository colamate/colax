/**
 * @name PluginConfigDialog.tsx
 * @description 单个配置字段的受控输入；布尔字段用开关，其余按 kind 渲染。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type FormEvent, type ReactElement } from 'react'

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Switch } from '@widget/ui/switch'
import type { SkillItem } from '@widget/api/interface/assets'
import type {
  MarketPlugin,
  PluginConfigField,
  PluginConfigValue,
} from '@pages/assets/interface/types'
import {
  defaultPluginConfig,
  pluginPermissionLabel,
  readPluginConfigFromSkill,
  validatePluginConfig,
} from '@pages/assets/lib/plugin-catalog'
import styles from '@pages/assets/components/PluginConfigDialog.module.css'

interface PluginConfigDialogProps {
  readonly plugin: MarketPlugin
  readonly skill?: SkillItem
  readonly onClose: () => void
  readonly onSubmit: (values: Record<string, PluginConfigValue>) => Promise<void>
}

function fieldIdOf(key: string): string {
  return `plugin-config-${key}`
}

/** 单个配置字段的受控输入；布尔字段用开关，其余按 kind 渲染。 */
function PluginConfigFieldInput(props: {
  readonly field: PluginConfigField
  readonly value: PluginConfigValue
  readonly onChange: (value: PluginConfigValue) => void
}): ReactElement {
  const { field, value } = props
  const id = fieldIdOf(field.key)
  const descriptionId = field.description === undefined ? undefined : `${id}-desc`

  if (field.kind === 'boolean') {
    return (
      <div className={styles.field}>
        <label className={styles.switchRow} htmlFor={id}>
          <span className={styles.fieldHeader}>
            <span>{field.label}</span>
          </span>
          <Switch
            id={id}
            checked={value === true}
            aria-describedby={descriptionId}
            onCheckedChange={(checked) => props.onChange(checked)}
          />
        </label>
        {field.description !== undefined && (
          <p id={descriptionId} className={styles.description}>
            {field.description}
          </p>
        )}
      </div>
    )
  }

  if (field.kind === 'select') {
    return (
      <div className={styles.field}>
        <Label htmlFor={id}>
          {field.label}
          {field.required === true && (
            <span className={styles.required} aria-hidden>
              *
            </span>
          )}
        </Label>
        <Select
          value={typeof value === 'string' ? value : field.defaultValue}
          onValueChange={(next) => props.onChange(next)}
        >
          <SelectTrigger id={id} aria-describedby={descriptionId}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {field.description !== undefined && (
          <p id={descriptionId} className={styles.description}>
            {field.description}
          </p>
        )}
      </div>
    )
  }

  const textValue = typeof value === 'string' ? value : String(field.defaultValue)
  return (
    <div className={styles.field}>
      <Label htmlFor={id}>
        {field.label}
        {field.required === true && (
          <span className={styles.required} aria-hidden>
            *
          </span>
        )}
      </Label>
      <Input
        id={id}
        type={field.kind === 'number' ? 'number' : 'text'}
        inputMode={field.kind === 'number' ? 'numeric' : undefined}
        min={field.kind === 'number' ? field.min : undefined}
        max={field.kind === 'number' ? field.max : undefined}
        value={textValue}
        placeholder={field.placeholder}
        aria-describedby={descriptionId}
        aria-required={field.required === true}
        onChange={(event) => props.onChange(event.target.value)}
      />
      {field.description !== undefined && (
        <p id={descriptionId} className={styles.description}>
          {field.description}
        </p>
      )}
    </div>
  )
}

/**
 * 插件安装 / 配置弹窗：按市场目录的动态字段渲染表单，提交前做范围与必填校验。
 * 校验或保存失败时就地展示错误，不关闭弹窗以便用户修正。
 * 调用方按插件与技能 id 设置 key，切换目标时自动重置草稿。
 */
export function PluginConfigDialog(props: PluginConfigDialogProps): ReactElement {
  const { plugin, skill } = props
  const [values, setValues] = useState<Record<string, PluginConfigValue>>(() =>
    readPluginConfigFromSkill(plugin, skill),
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const setField = (key: string, value: PluginConfigValue): void => {
    setValues((current) => ({ ...current, [key]: value }))
    setError(null)
  }

  const restoreDefaults = (): void => {
    setValues(defaultPluginConfig(plugin))
    setError(null)
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const message = validatePluginConfig(plugin, values)
    if (message !== null) {
      setError(message)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await props.onSubmit(values)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  const isInstalled = skill !== undefined
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) props.onClose()
      }}
    >
      <DialogContent className={styles.content} data-testid="plugin-config-dialog">
        <DialogHeader>
          <DialogTitle>{isInstalled ? `配置 ${plugin.name}` : `安装 ${plugin.name}`}</DialogTitle>
          <DialogDescription>{plugin.description}</DialogDescription>
        </DialogHeader>
        <form className={styles.form} noValidate onSubmit={(event) => void submit(event)}>
          <div className={styles.meta}>
            <span>v{plugin.version}</span>
            <span>{plugin.author}</span>
            <div className={styles.permissions} aria-label="所需权限">
              {plugin.permissions.map((permission) => (
                <span key={permission} className={styles.permission}>
                  {pluginPermissionLabel(permission)}
                </span>
              ))}
            </div>
          </div>
          {plugin.configFields.map((field) => (
            <PluginConfigFieldInput
              key={field.key}
              field={field}
              value={values[field.key] ?? field.defaultValue}
              onChange={(value) => setField(field.key, value)}
            />
          ))}
          {error !== null && (
            <div className={styles.error} role="alert">
              {error}
            </div>
          )}
          <DialogFooter className={styles.footer}>
            <Button
              type="button"
              variant="ghost"
              className={styles.reset}
              onClick={restoreDefaults}
              disabled={submitting}
            >
              恢复默认
            </Button>
            <Button type="button" variant="outline" onClick={props.onClose} disabled={submitting}>
              取消
            </Button>
            <Button type="submit" disabled={submitting}>
              {isInstalled ? '保存配置' : '安装'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
