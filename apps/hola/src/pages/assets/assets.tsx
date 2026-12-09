/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Plus, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@/widgets/ui/alert'
import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { ConfirmDialog } from '@/widgets/ui/confirm-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/widgets/ui/tabs'
import { cn } from '@/widgets/lib/cn'
import { api } from '../../widgets/api/api'
import type { AgentItem, McpServerItem, SkillItem } from '../../widgets/api/interface/assets'
import type { AssetFormValues, AssetKind, AssetTab, MarketPlugin } from './interface/types'
import { describe } from '../../widgets/lib/describe-error'
import { parseConfig } from './lib/asset-config'
import { AssetFormDialog } from './components/AssetFormDialog'
import { AssetGrid } from './components/AssetGrid'

/** 内置插件目录；真实 registry 接口就绪前先用静态列表。 */
const PLUGIN_CATALOG: MarketPlugin[] = [
  {
    id: 'web-search',
    name: '网页检索',
    description: '在回答前检索公开网页，并在回复中保留引用来源。',
    category: '搜索',
  },
  {
    id: 'document-export',
    name: '文档导出',
    description: '把当前会话整理成 Markdown、Word 或 PDF 草稿。',
    category: '效率',
  },
  {
    id: 'git-review',
    name: '代码评审',
    description: '读取工作区 diff，按团队规范生成评审意见。',
    category: '开发',
  },
  {
    id: 'meeting-notes',
    name: '会议纪要',
    description: '从对话或录音转写中提取结论、待办与负责人。',
    category: '办公',
  },
]

const DEFAULT_FORM: AssetFormValues = {
  name: '',
  source: 'local',
  transport: 'stdio',
  description: '',
  configText: '',
  enabled: true,
}

/** 资产管理页：Agents、Skills、MCPs 与插件市场。 */
export function Assets(): ReactElement {
  const [tab, setTab] = useState<AssetTab>('agents')
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [mcps, setMcps] = useState<McpServerItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{
    kind: AssetKind
    id?: string
    values: AssetFormValues
  } | null>(null)
  const [form, setForm] = useState<AssetFormValues>(DEFAULT_FORM)
  const [pendingDelete, setPendingDelete] = useState<{
    kind: AssetKind
    id: string
    name: string
  } | null>(null)
  const [pendingPlugin, setPendingPlugin] = useState<MarketPlugin | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [skillResult, mcpResult, agentResult] = await Promise.all([
        api.listSkills(),
        api.listMcpServers(),
        api.listAgents(),
      ])
      setSkills(skillResult.skills)
      setMcps(mcpResult.mcpServers)
      setAgents(agentResult.agents)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = (kind: AssetKind): void => {
    setEditing({ kind, values: { ...DEFAULT_FORM } })
    setForm({ ...DEFAULT_FORM })
  }

  const openEdit = (kind: AssetKind, item: SkillItem | McpServerItem | AgentItem): void => {
    const values: AssetFormValues = {
      name: item.name,
      enabled: item.enabled,
      configText:
        'config' in item && item.config !== null && item.config !== undefined
          ? JSON.stringify(item.config, null, 2)
          : '',
      source: kind === 'skill' ? (item as SkillItem).source : 'local',
      transport: kind === 'mcp' ? (item as McpServerItem).transport : 'stdio',
      description: kind === 'agent' ? ((item as AgentItem).description ?? '') : '',
    }
    setEditing({ kind, id: item.id, values })
    setForm(values)
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (editing === null) {
      return
    }
    if (form.name.trim() === '') {
      setError('请输入名称')
      return
    }
    let config: Record<string, unknown> | undefined
    try {
      config = parseConfig(form.configText)
    } catch {
      setError('配置 JSON 格式不正确')
      return
    }
    try {
      if (editing.kind === 'skill') {
        const payload = {
          name: form.name.trim(),
          source: form.source,
          config,
          enabled: form.enabled,
        }
        if (editing.id === undefined) await api.createSkill(payload)
        else await api.updateSkill(editing.id, payload)
      } else if (editing.kind === 'mcp') {
        const payload = {
          name: form.name.trim(),
          transport: form.transport,
          config,
          enabled: form.enabled,
        }
        if (editing.id === undefined) await api.createMcpServer(payload)
        else await api.updateMcpServer(editing.id, payload)
      } else {
        const payload = {
          name: form.name.trim(),
          description: form.description.trim() === '' ? undefined : form.description.trim(),
          config,
          enabled: form.enabled,
        }
        if (editing.id === undefined) await api.createAgent(payload)
        else await api.updateAgent(editing.id, payload)
      }
      toast.success('已保存')
      setEditing(null)
      setError(null)
      await load()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const remove = async (): Promise<void> => {
    if (pendingDelete === null) {
      return
    }
    try {
      if (pendingDelete.kind === 'skill') await api.deleteSkill(pendingDelete.id)
      else if (pendingDelete.kind === 'mcp') await api.deleteMcpServer(pendingDelete.id)
      else await api.deleteAgent(pendingDelete.id)
      toast.success('已删除')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setPendingDelete(null)
    }
  }

  const toggle = async (kind: AssetKind, id: string, enabled: boolean): Promise<void> => {
    try {
      if (kind === 'skill') await api.updateSkill(id, { enabled })
      else if (kind === 'mcp') await api.updateMcpServer(id, { enabled })
      else await api.updateAgent(id, { enabled })
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const installedPlugins = new Map<string, SkillItem>()
  for (const skill of skills) {
    const pluginId = skill.config?.pluginId
    if (skill.source === 'registry' && typeof pluginId === 'string') {
      installedPlugins.set(pluginId, skill)
    }
  }

  const installPlugin = async (plugin: MarketPlugin): Promise<void> => {
    try {
      await api.createSkill({
        name: `plugin-${plugin.id}`,
        source: 'registry',
        config: { pluginId: plugin.id, displayName: plugin.name },
        enabled: true,
      })
      toast.success(`已安装 ${plugin.name}`)
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const uninstallPlugin = async (): Promise<void> => {
    if (pendingPlugin === null) {
      return
    }
    const installed = installedPlugins.get(pendingPlugin.id)
    if (installed === undefined) {
      setPendingPlugin(null)
      return
    }
    try {
      await api.deleteSkill(installed.id)
      toast.success(`已卸载 ${pendingPlugin.name}`)
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setPendingPlugin(null)
    }
  }

  const total =
    tab === 'skills'
      ? skills.length
      : tab === 'mcps'
        ? mcps.length
        : tab === 'agents'
          ? agents.length
          : PLUGIN_CATALOG.length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">共 {total} 项</div>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={tab} onValueChange={(value) => setTab(value as AssetTab)}>
            <TabsList>
              <TabsTrigger value="agents">Agents</TabsTrigger>
              <TabsTrigger value="skills">Skills</TabsTrigger>
              <TabsTrigger value="mcps">MCPs</TabsTrigger>
              <TabsTrigger value="plugins">Plugin</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn(loading && 'animate-spin')} />
            刷新
          </Button>
          {tab !== 'plugins' && (
            <Button
              size="sm"
              onClick={() =>
                openCreate(tab === 'skills' ? 'skill' : tab === 'mcps' ? 'mcp' : 'agent')
              }
            >
              <Plus />
              新建
            </Button>
          )}
        </div>
      </div>

      {error !== null && (
        <Alert variant="destructive" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Tabs value={tab} onValueChange={(value) => setTab(value as AssetTab)}>
        <TabsContent value="agents" className="mt-0">
          <AssetGrid
            items={agents.map((item) => ({
              id: item.id,
              name: item.name,
              meta: 'preset',
              description:
                item.description ?? (item.config === null ? '' : JSON.stringify(item.config)),
              enabled: item.enabled,
            }))}
            emptyText="还没有 Agents，点击右上角“新建”。"
            onEdit={(id) => {
              const item = agents.find((row) => row.id === id)
              if (item !== undefined) openEdit('agent', item)
            }}
            onToggle={(id, enabled) => void toggle('agent', id, enabled)}
            onDelete={(id) => {
              const item = agents.find((row) => row.id === id)
              if (item !== undefined) setPendingDelete({ kind: 'agent', id, name: item.name })
            }}
          />
        </TabsContent>
        <TabsContent value="skills" className="mt-0">
          <AssetGrid
            items={skills.map((item) => ({
              id: item.id,
              name: item.name,
              meta: item.source,
              description: item.config === null ? '' : JSON.stringify(item.config),
              enabled: item.enabled,
            }))}
            emptyText="还没有 Skills，点击右上角“新建”。"
            onEdit={(id) => {
              const item = skills.find((row) => row.id === id)
              if (item !== undefined) openEdit('skill', item)
            }}
            onToggle={(id, enabled) => void toggle('skill', id, enabled)}
            onDelete={(id) => {
              const item = skills.find((row) => row.id === id)
              if (item !== undefined) setPendingDelete({ kind: 'skill', id, name: item.name })
            }}
          />
        </TabsContent>
        <TabsContent value="mcps" className="mt-0">
          <AssetGrid
            items={mcps.map((item) => ({
              id: item.id,
              name: item.name,
              meta: item.transport,
              description: item.config === null ? '' : JSON.stringify(item.config),
              enabled: item.enabled,
            }))}
            emptyText="还没有 MCP 服务，点击右上角“新建”。"
            onEdit={(id) => {
              const item = mcps.find((row) => row.id === id)
              if (item !== undefined) openEdit('mcp', item)
            }}
            onToggle={(id, enabled) => void toggle('mcp', id, enabled)}
            onDelete={(id) => {
              const item = mcps.find((row) => row.id === id)
              if (item !== undefined) setPendingDelete({ kind: 'mcp', id, name: item.name })
            }}
          />
        </TabsContent>
        <TabsContent value="plugins" className="mt-0">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {PLUGIN_CATALOG.map((plugin) => {
              const installed = installedPlugins.get(plugin.id)
              return (
                <Card key={plugin.id}>
                  <CardContent className="flex h-full flex-col gap-3 p-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{plugin.name}</span>
                      <Badge variant="secondary" className="ml-auto">
                        {plugin.category}
                      </Badge>
                    </div>
                    <p className="flex-1 text-xs leading-5 text-muted-foreground">
                      {plugin.description}
                    </p>
                    <div className="flex items-center justify-between">
                      <Badge variant={installed === undefined ? 'outline' : 'success'}>
                        {installed === undefined ? '未安装' : '已安装'}
                      </Badge>
                      {installed === undefined ? (
                        <Button size="sm" onClick={() => void installPlugin(plugin)}>
                          安装
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setPendingPlugin(plugin)}
                        >
                          卸载
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>

      <AssetFormDialog
        editing={editing === null ? null : { kind: editing.kind, id: editing.id }}
        form={form}
        error={error}
        onFormChange={setForm}
        onClose={() => setEditing(null)}
        onSubmit={(event) => void submit(event)}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`删除 ${pendingDelete?.name ?? '资产'}？`}
        description="删除后无法恢复。"
        confirmText="删除"
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => void remove()}
      />

      <ConfirmDialog
        open={pendingPlugin !== null}
        title={`卸载 ${pendingPlugin?.name ?? '插件'}？`}
        description="卸载后可以随时从市场重新安装。"
        confirmText="卸载"
        onOpenChange={(open) => {
          if (!open) setPendingPlugin(null)
        }}
        onConfirm={() => void uninstallPlugin()}
      />
    </div>
  )
}
