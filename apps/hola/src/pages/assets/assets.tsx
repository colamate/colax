/**
 * @name assets.tsx
 * @description 资产管理页：Agents、Skills、MCPs 与插件市场，支持导入、状态、探测、重试与同步。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Plus, RefreshCw, Upload } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@widget/ui/tabs'
import { api } from '@widget/api/api'
import type {
  AgentItem,
  AssetCapabilities,
  AssetImportSource,
  McpImportSource,
  McpServerItem,
  SkillItem,
} from '@widget/api/interface/assets'
import type {
  AssetFormValues,
  AssetKind,
  AssetTab,
  MarketPlugin,
  PluginConfigValue,
} from '@pages/assets/interface/types'
import { describe } from '@widget/lib/describe-error'
import { parseConfig } from '@pages/assets/lib/asset-config'
import {
  canRetryMcpStatus,
  isTransitionalStatus,
  mcpStatusInfo,
  skillStatusInfo,
} from '@pages/assets/lib/asset-status'
import {
  PLUGIN_CATALOG,
  buildPluginSkillConfig,
  buildPluginSkillManifest,
} from '@pages/assets/lib/plugin-catalog'
import { AssetFormDialog } from '@pages/assets/components/AssetFormDialog'
import { AssetGrid, type AssetGridItem } from '@pages/assets/components/AssetGrid'
import { AssetImportDialog } from '@pages/assets/components/AssetImportDialog'
import { AssetMarket } from '@pages/assets/components/AssetMarket'
import { PluginMarket } from '@pages/assets/components/PluginMarket'
import { HubMarket } from '@pages/assets/components/HubMarket'
import styles from '@pages/assets/assets.module.css'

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
  const [capabilities, setCapabilities] = useState<AssetCapabilities | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importKind, setImportKind] = useState<'skill' | 'mcp' | null>(null)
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

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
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
      if (!silent) setError(describe(caught))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    api
      .capabilities()
      .then((result) => setCapabilities(result.capabilities))
      .catch(() => setCapabilities(null))
  }, [load])

  const polling =
    skills.some((item) => isTransitionalStatus(item.status)) ||
    mcps.some((item) => isTransitionalStatus(item.status))
  useEffect(() => {
    if (!polling) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, 2000)
    return () => window.clearInterval(timer)
  }, [polling, load])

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
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const importAsset = async (input: {
    source: AssetImportSource
    enabled: boolean
  }): Promise<void> => {
    if (importKind === null) return
    try {
      if (importKind === 'skill') {
        const result = await api.importSkill(input)
        toast.success(`已导入 ${result.skill.name}`)
      } else {
        const result = await api.importMcpServer({
          source: input.source as McpImportSource,
          enabled: input.enabled,
        })
        toast.success(`已导入 ${result.mcpServer.name}`)
      }
      await load(true)
      setImportKind(null)
    } catch (caught) {
      throw new Error(describe(caught), { cause: caught })
    }
  }

  const probeSkill = async (id: string): Promise<void> => {
    try {
      const result = await api.probeSkill(id)
      toast.success(`Skill 状态：${skillStatusInfo(result.skill.status).label}`)
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const syncSkill = async (id: string): Promise<void> => {
    try {
      const result = await api.syncSkill(id)
      toast.success(`Skill 同步：${skillStatusInfo(result.skill.status).label}`)
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const probeMcp = async (id: string): Promise<void> => {
    try {
      const result = await api.probeMcpServer(id)
      toast.success(`MCP 状态：${mcpStatusInfo(result.mcpServer.status).label}`)
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const retryMcp = async (id: string): Promise<void> => {
    try {
      const result = await api.retryMcpServer(id)
      toast.success(`MCP 重试：${mcpStatusInfo(result.mcpServer.status).label}`)
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const syncMcp = async (id: string): Promise<void> => {
    try {
      const result = await api.syncMcpServer(id)
      toast.success(`MCP 同步：${mcpStatusInfo(result.mcpServer.status).label}`)
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const installPlugin = async (
    plugin: MarketPlugin,
    values: Record<string, PluginConfigValue>,
  ): Promise<void> => {
    try {
      await api.importSkill({
        source: { kind: 'inline', manifest: buildPluginSkillManifest(plugin, values) },
        enabled: true,
      })
      toast.success(`已安装 ${plugin.name}`)
      await load(true)
    } catch (caught) {
      throw new Error(describe(caught), { cause: caught })
    }
  }

  const configurePlugin = async (
    skill: SkillItem,
    plugin: MarketPlugin,
    values: Record<string, PluginConfigValue>,
  ): Promise<void> => {
    try {
      await api.updateSkill(skill.id, {
        manifest: buildPluginSkillManifest(plugin, values),
        config: buildPluginSkillConfig(plugin, values),
      })
      toast.success(`已更新 ${plugin.name} 配置`)
      await load(true)
    } catch (caught) {
      throw new Error(describe(caught), { cause: caught })
    }
  }

  const togglePlugin = async (skill: SkillItem, enabled: boolean): Promise<void> => {
    try {
      await api.updateSkill(skill.id, { enabled })
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const uninstallPlugin = async (plugin: MarketPlugin, skill: SkillItem): Promise<void> => {
    try {
      await api.deleteSkill(skill.id)
      toast.success(`已卸载 ${plugin.name}`)
      await load(true)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const skillItems: AssetGridItem[] = skills.map((item) => {
    const status = skillStatusInfo(item.status)
    return {
      id: item.id,
      name: item.name,
      meta: item.source,
      description:
        item.description !== ''
          ? item.description
          : item.config === null
            ? ''
            : JSON.stringify(item.config),
      enabled: item.enabled,
      statusLabel: status.label,
      statusTone: status.tone,
      statusMessage: item.statusMessage,
      metaExtra: `v${item.version}${
        item.runtimeCapabilities === null || item.runtimeCapabilities === undefined
          ? ''
          : ` · ${item.runtimeCapabilities.join(' / ')}`
      }`,
      ...(item.manifest !== null ? { onProbe: () => void probeSkill(item.id) } : {}),
      ...(item.manifest !== null ? { onSync: () => void syncSkill(item.id) } : {}),
    }
  })

  const mcpItems: AssetGridItem[] = mcps.map((item) => {
    const status = mcpStatusInfo(item.status)
    const toolText = item.toolCount > 0 ? ` · ${item.toolCount} 个工具` : ''
    const secretText =
      item.secretKeys.length > 0 ? ` · 已配置 ${item.secretKeys.length} 项密钥` : ''
    return {
      id: item.id,
      name: item.name,
      meta: item.transport,
      description:
        item.description !== ''
          ? item.description
          : item.config === null
            ? ''
            : JSON.stringify(item.config),
      enabled: item.enabled,
      statusLabel: status.label,
      statusTone: status.tone,
      statusMessage: item.statusMessage,
      metaExtra: `${item.serverName ?? item.transport}${toolText}${secretText}`,
      onProbe: () => void probeMcp(item.id),
      ...(canRetryMcpStatus(item.status) ? { onRetry: () => void retryMcp(item.id) } : {}),
      onSync: () => void syncMcp(item.id),
    }
  })

  const total =
    tab === 'skills'
      ? skills.length
      : tab === 'mcps'
        ? mcps.length
        : tab === 'agents'
          ? agents.length
          : PLUGIN_CATALOG.length

  return (
    <div className={`compt-Assets ${styles.page}`}>
      <div className={styles.toolbar}>
        <div className={styles.total}>
          {tab === 'market' ? 'Skills / MCP 市场' : `共 ${total} 项`}
        </div>
        <div className={styles.actions}>
          <Tabs value={tab} onValueChange={(value) => setTab(value as AssetTab)}>
            <TabsList>
              <TabsTrigger value="agents">Agents</TabsTrigger>
              <TabsTrigger value="skills">Skills</TabsTrigger>
              <TabsTrigger value="mcps">MCPs</TabsTrigger>
              <TabsTrigger value="plugins">Plugin</TabsTrigger>
              <TabsTrigger value="market">市场</TabsTrigger>
              <TabsTrigger value="hub" data-testid="hub-tab">
                Hub
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw />
            刷新
          </Button>
          {(tab === 'skills' || tab === 'mcps') && (
            <Button
              variant="outline"
              size="sm"
              data-testid="asset-import-button"
              onClick={() => setImportKind(tab === 'skills' ? 'skill' : 'mcp')}
            >
              <Upload />
              导入
            </Button>
          )}
          {tab !== 'plugins' && tab !== 'market' && tab !== 'hub' && (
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
            items={skillItems}
            emptyText="还没有 Skills，点击右上角“导入”粘贴 SKILL.md 或从 URL 导入。"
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
        <TabsContent value="mcps" className={styles.tabContent}>
          <AssetGrid
            items={mcpItems}
            emptyText="还没有 MCP 服务，点击右上角“导入”粘贴 manifest JSON。"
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
        <TabsContent value="market" className={styles.tabContent}>
          <AssetMarket
            skills={skills}
            mcps={mcps}
            capabilities={capabilities}
            onImported={() => load(true)}
          />
        </TabsContent>
        <TabsContent value="hub" className={styles.tabContent}>
          <HubMarket />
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

      {importKind !== null && (
        <AssetImportDialog
          kind={importKind}
          capabilities={capabilities}
          onClose={() => setImportKind(null)}
          onSubmit={importAsset}
        />
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`删除 ${pendingDelete?.name ?? '资产'}？`}
        description="删除后无法恢复，下一会话起不再可用。"
        confirmText="删除"
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
