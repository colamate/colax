/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  Plug,
  AppWindow,
  Blocks,
  LogOut,
  Pencil,
  Plus,
  Puzzle,
  Trash2,
  UserRound,
} from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { api, type Account, type ProviderDraft, type ProviderItem } from '../../widgets/apis/client'
import type { Density, Preferences, ThemeMode } from '../../widgets/constants/preferences'
import { describe } from '../../widgets/libs/describe-error'

/** 设置抽屉的五个分区。 */
export type SettingsTab = 'account' | 'appearance' | 'providers' | 'extensions' | 'programs'

const TABS: Array<{ key: SettingsTab; label: string; icon: ReactElement }> = [
  { key: 'account', label: '用户中心', icon: <UserRound /> },
  { key: 'appearance', label: '外观和主题', icon: <AppWindow /> },
  { key: 'providers', label: '供应商', icon: <Plug /> },
  { key: 'extensions', label: '扩展', icon: <Blocks /> },
  { key: 'programs', label: '程序', icon: <Puzzle /> },
]

const KIND_OPTIONS: Array<{ value: ProviderItem['kind']; label: string }> = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'custom', label: 'OpenAI 兼容' },
]

const KIND_LABELS: Record<ProviderItem['kind'], string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  deepseek: 'DeepSeek',
  custom: 'OpenAI 兼容',
}

/**
 * 应用设置弹窗：用户中心、外观、供应商、扩展入口与预留程序。
 * 居中弹出，宽度与会话输入框一致（max-w 760px）；扩展管理本身在独立抽屉中打开。
 */
export function SettingsDrawer(props: {
  open: boolean
  tab: SettingsTab
  account: Account | null
  email: string
  preferences: Preferences
  onTabChange(tab: SettingsTab): void
  onClose(): void
  onPreferencesChange(next: Preferences): void
  onOpenAssets(): void
  onSignOut(): void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="max-h-[85vh] w-[calc(100%-2rem)] max-w-[760px] gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>管理账户、外观、模型供应商与扩展。</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-border p-3 sm:w-36 sm:flex-col sm:border-b-0 sm:border-r">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors [&_svg]:size-4',
                  props.tab === tab.key
                    ? 'bg-accent font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
                onClick={() => props.onTabChange(tab.key)}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="max-h-[60vh] min-h-0 flex-1 overflow-y-auto p-5 sm:max-h-[70vh]">
            {props.tab === 'account' && (
              <AccountPanel
                account={props.account}
                email={props.email}
                onSignOut={props.onSignOut}
              />
            )}
            {props.tab === 'appearance' && (
              <AppearancePanel
                preferences={props.preferences}
                onChange={props.onPreferencesChange}
              />
            )}
            {props.tab === 'providers' && <ProviderPanel />}
            {props.tab === 'extensions' && <ExtensionsPanel onOpenAssets={props.onOpenAssets} />}
            {props.tab === 'programs' && <ProgramsPanel />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function AccountPanel(props: {
  account: Account | null
  email: string
  onSignOut(): void
}): ReactElement {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Avatar className="size-14">
          <AvatarFallback>
            <UserRound className="size-6" />
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="text-lg font-semibold">{props.account?.displayName ?? 'Hola 用户'}</div>
          <div className="truncate text-sm text-muted-foreground">{props.email}</div>
        </div>
      </div>

      <Card className="shadow-none">
        <CardContent className="space-y-2 p-4 text-sm">
          <MetaRow label="用户 ID" value={props.account?.id ?? '—'} mono />
          <MetaRow
            label="账号状态"
            value={props.account?.status === 'active' ? '正常' : '已停用'}
          />
          <MetaRow
            label="注册时间"
            value={
              props.account === null
                ? '—'
                : new Date(props.account.createdAt).toLocaleString('zh-CN')
            }
          />
        </CardContent>
      </Card>

      <Button
        variant="outline"
        className="w-full border-border text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={props.onSignOut}
      >
        <LogOut />
        退出登录
      </Button>
    </div>
  )
}

function AppearancePanel(props: {
  preferences: Preferences
  onChange(next: Preferences): void
}): ReactElement {
  const { preferences } = props
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div className="text-sm font-semibold">主题</div>
        <p className="text-xs text-muted-foreground">跟随系统会随操作系统自动切换明暗。</p>
        <OptionGroup<ThemeMode>
          value={preferences.themeMode}
          onChange={(themeMode) => props.onChange({ ...preferences, themeMode })}
          options={[
            { value: 'light', label: '明亮模式' },
            { value: 'dark', label: '暗黑模式' },
            { value: 'system', label: '跟随系统' },
          ]}
        />
      </section>

      <Separator />

      <section className="space-y-2">
        <div className="text-sm font-semibold">布局</div>
        <p className="text-xs text-muted-foreground">调整控件高度与留白，长列表更适合紧凑布局。</p>
        <OptionGroup<Density>
          value={preferences.density}
          onChange={(density) => props.onChange({ ...preferences, density })}
          options={[
            { value: 'compact', label: '紧凑' },
            { value: 'standard', label: '标准' },
            { value: 'relaxed', label: '宽松' },
          ]}
        />
      </section>

      <Separator />

      <section className="space-y-2">
        <div className="text-sm font-semibold">预览</div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span className="grid size-5 place-items-center rounded-md bg-foreground text-[9px] font-semibold text-background">
              H
            </span>
            Hola
          </div>
          <div className="mt-2 rounded-xl bg-muted px-3 py-2 text-[11px] leading-5">
            这是 AI 回复的排版预览，正文使用系统字体与舒适行高。
          </div>
          <div className="ml-auto mt-2 w-fit max-w-[85%] rounded-xl rounded-br-md bg-secondary px-3 py-2 text-[11px] leading-5">
            这是一条用户消息。
          </div>
          <div className="mt-3 flex items-center justify-between rounded-2xl border border-border bg-card px-3 py-2 text-[10px] text-muted-foreground">
            给 Hola 发消息…
            <span className="grid size-5 place-items-center rounded-full bg-foreground text-background">
              ↑
            </span>
          </div>
        </div>
      </section>
    </div>
  )
}

function OptionGroup<T extends string>(props: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}): ReactElement {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cn(
            'rounded-md px-2 py-1.5 text-xs transition-colors',
            props.value === option.value
              ? 'bg-background font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
          aria-pressed={props.value === option.value}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function ExtensionsPanel(props: { onOpenAssets(): void }): ReactElement {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        管理 Agents（角色）、Skills（技能）、MCP
        服务和插件市场。扩展会在新会话或下一次模型调用时生效。
      </p>
      <Card className="shadow-none">
        <CardContent className="flex items-center gap-3 p-4">
          <div className="grid size-10 place-items-center rounded-lg bg-muted">
            <Blocks className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">资产管理</div>
            <div className="text-xs text-muted-foreground">
              安装、启停与配置 Agents / Skills / MCPs / Plugin
            </div>
          </div>
          <Button onClick={props.onOpenAssets}>打开</Button>
        </CardContent>
      </Card>
    </div>
  )
}

function ProgramsPanel(): ReactElement {
  const programs = [
    { name: 'Gmail', description: '读取邮件、生成回复草稿' },
    { name: '百度搜索', description: '在对话中检索实时网页信息' },
    { name: '百度网盘', description: '挂载文件与目录作为会话资源' },
  ]
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        程序会把第三方服务接入 Hola 的对话能力。以下入口为下一阶段规划，当前版本暂未开放。
      </p>
      <div className="space-y-2">
        {programs.map((item) => (
          <Card key={item.name} className="shadow-none">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{item.name}</div>
                <div className="text-xs text-muted-foreground">{item.description}</div>
              </div>
              <Badge variant="outline">敬请期待</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

interface ProviderFormValues {
  kind: ProviderItem['kind']
  label: string
  baseUrl: string
  model: string
  apiKey: string
  contextWindow: string
  maxOutput: string
  reasoning: boolean
  priority: string
  isDefault: boolean
  enabled: boolean
}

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

function ProviderPanel(): ReactElement {
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<ProviderItem | null | undefined>(undefined)
  const [form, setForm] = useState<ProviderFormValues>(EMPTY_PROVIDER)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ProviderItem | null>(null)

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

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">模型供应商</div>
          <div className="text-xs text-muted-foreground">
            对接 OpenAI 兼容接口；密钥只写不读，默认供应商会用于新会话。
          </div>
        </div>
        <Button onClick={() => openEditor(null)}>
          <Plus />
          添加
        </Button>
      </div>

      {providers.length === 0 ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          还没有供应商，默认使用 Server 环境变量中的模型路由。
        </div>
      ) : (
        <div className="space-y-2">
          {providers.map((provider) => (
            <Card key={provider.id} className="shadow-none">
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold">{provider.label}</span>
                  <Badge variant="secondary">{KIND_LABELS[provider.kind]}</Badge>
                  {provider.isDefault && <Badge>默认</Badge>}
                  {!provider.enabled && <Badge variant="outline">已停用</Badge>}
                  <div className="ml-auto flex items-center gap-1">
                    {!provider.isDefault && (
                      <Button variant="ghost" size="sm" onClick={() => void makeDefault(provider)}>
                        设为默认
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label="编辑供应商"
                      onClick={() => openEditor(provider)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive hover:text-destructive"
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
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  <span>模型：{provider.model ?? '跟随环境默认'}</span>
                  <span>上下文：{provider.contextWindow ?? '继承'}</span>
                  <span>最大输出：{provider.maxOutput ?? '继承'}</span>
                  <span>推理：{provider.reasoning ? '已开启' : '关闭'}</span>
                  <span>优先级：{provider.priority}</span>
                  <span>密钥：{provider.hasApiKey ? '已保存' : '未设置'}</span>
                </div>
                {provider.baseUrl !== null && (
                  <div className="truncate font-mono text-[10px] text-muted-foreground">
                    {provider.baseUrl}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {loading && providers.length === 0 && (
        <div className="flex justify-center py-6">
          <Spinner className="size-5" />
        </div>
      )}

      <Dialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing === null || editing === undefined ? '添加供应商' : '编辑供应商'}
            </DialogTitle>
            <DialogDescription>密钥只写存储，保存后不会再显示。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void submit(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="provider-label">名称</Label>
                <Input
                  id="provider-label"
                  value={form.label}
                  onChange={(event) => setForm({ ...form, label: event.target.value })}
                  placeholder="例如：DeepSeek 官方"
                  maxLength={128}
                />
              </div>
              <div className="space-y-1.5">
                <Label>类型</Label>
                <Select
                  value={form.kind}
                  onValueChange={(kind: ProviderItem['kind']) => setForm({ ...form, kind })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KIND_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="provider-base">Base URL</Label>
              <Input
                id="provider-base"
                value={form.baseUrl}
                onChange={(event) => setForm({ ...form, baseUrl: event.target.value })}
                placeholder="https://api.deepseek.com/v1"
                maxLength={512}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="provider-model">模型</Label>
                <Input
                  id="provider-model"
                  value={form.model}
                  onChange={(event) => setForm({ ...form, model: event.target.value })}
                  placeholder="deepseek-chat"
                  maxLength={128}
                />
              </div>
              <div className="space-y-1.5">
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

            <div className="grid gap-4 sm:grid-cols-3">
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

            <div className="space-y-2 border-t border-border pt-3">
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

            {error !== null && <div className="text-sm text-destructive">{error}</div>}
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
    <div className="space-y-1.5">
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
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-sm">{props.label}</div>
        {props.hint !== undefined && (
          <div className="text-[11px] text-muted-foreground">{props.hint}</div>
        )}
      </div>
      <Switch checked={props.checked} onCheckedChange={props.onChange} />
    </div>
  )
}

function MetaRow(props: { label: string; value: string; mono?: boolean }): ReactElement {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{props.label}</span>
      <span
        className={cn('min-w-0 flex-1 truncate text-xs', props.mono === true && 'font-mono')}
        title={props.value}
      >
        {props.value}
      </span>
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
