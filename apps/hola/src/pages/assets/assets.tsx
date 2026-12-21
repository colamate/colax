/**
 * @name assets.tsx
 * @description 资产管理页：Agents、Skills、MCPs 与插件市场。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Plus, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@widget/ui/tabs'
import { api } from '@widget/api/api'
import type { AgentItem, McpServerItem, SkillItem } from '@widget/api/interface/assets'
import type {
  AssetFormValues,
  AssetKind,
  AssetTab,
  MarketPlugin,
  PluginConfigValue,
} from '@pages/assets/interface/types'
import { describe } from '@widget/lib/describe-error'
import { parseConfig } from '@pages/assets/lib/asset-config'
import { PLUGIN_CATALOG, buildPluginSkillConfig } from '@pages/assets/lib/plugin-catalog'
import { AssetFormDialog } from '@pages/assets/components/AssetFormDialog'
import { AssetGrid } from '@pages/assets/components/AssetGrid'
import { PluginMarket } from '@pages/assets/components/PluginMarket'
import styles from '@pages/assets/assets.module.css'

function isPluginSkill(skill: SkillItem): boolean {
  return skill.source === 'registry' && typeof skill.config?.pluginId === 'string'
}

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

  const regularSkills = skills.filter((skill) => !isPluginSkill(skill))

  const installPlugin = async (
    plugin: MarketPlugin,
    values: Record<string, PluginConfigValue>,
  ): Promise<void> => {
    try {
      await api.createSkill({
        name: `plugin-${plugin.id}`,
        source: 'registry',
        config: buildPluginSkillConfig(plugin, values),
        enabled: true,
      })
      toast.success(`已安装 ${plugin.name}`)
      await load()
    } catch (caught) {
      throw new Error(describe(caught))
    }
  }

  const configurePlugin = async (
    skill: SkillItem,
    plugin: MarketPlugin,
    values: Record<string, PluginConfigValue>,
  ): Promise<void> => {
    try {
      await api.updateSkill(skill.id, { config: buildPluginSkillConfig(plugin, values) })
      toast.success(`已更新 ${plugin.name} 配置`)
      await load()
    } catch (caught) {
      throw new Error(describe(caught))
    }
  }

  const togglePlugin = async (skill: SkillItem, enabled: boolean): Promise<void> => {
    try {
      await api.updateSkill(skill.id, { enabled })
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const uninstallPlugin = async (plugin: MarketPlugin, skill: SkillItem): Promise<void> => {
    try {
      await api.deleteSkill(skill.id)
      toast.success(`已卸载 ${plugin.name}`)
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const total =
    tab === 'skills'
      ? regularSkills.length
      : tab === 'mcps'
        ? mcps.length
        : tab === 'agents'
          ? agents.length
          : PLUGIN_CATALOG.length

  return (
    <div className={`compt-Assets ${styles.page}`}>
      <div className={styles.toolbar}>
        <div className={styles.total}>共 {total} 项</div>
        <div className={styles.actions}>
          <Tabs value={tab} onValueChange={(value) => setTab(value as AssetTab)}>
            <TabsList>
              <TabsTrigger value="agents">Agents</TabsTrigger>
              <TabsTrigger value="skills">Skills</TabsTrigger>
              <TabsTrigger value="mcps">MCPs</TabsTrigger>
              <TabsTrigger value="plugins">Plugin</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw />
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
        <TabsContent value="agents" className={styles.tabContent}>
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
        <TabsContent value="skills" className={styles.tabContent}>
          <AssetGrid
            items={regularSkills.map((item) => ({
              id: item.id,
              name: item.name,
              meta: item.source,
              description: item.config === null ? '' : JSON.stringify(item.config),
              enabled: item.enabled,
            }))}
            emptyText="还没有 Skills，点击右上角“新建”。"
            onEdit={(id) => {
              const item = regularSkills.find((row) => row.id === id)
              if (item !== undefined) openEdit('skill', item)
            }}
            onToggle={(id, enabled) => void toggle('skill', id, enabled)}
            onDelete={(id) => {
              const item = regularSkills.find((row) => row.id === id)
              if (item !== undefined) setPendingDelete({ kind: 'skill', id, name: item.name })
            }}
          />
        </TabsContent>
        <TabsContent value="mcps" className={styles.tabContent}>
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
        <TabsContent value="plugins" className={styles.tabContent}>
          <PluginMarket
            skills={skills}
            onInstall={installPlugin}
            onConfigure={configurePlugin}
            onToggle={togglePlugin}
            onUninstall={uninstallPlugin}
          />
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
    </div>
  )
}
