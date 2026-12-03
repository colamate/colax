/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  App as AntdApp,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { api, type AgentItem, type McpServerItem, type SkillItem } from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'
import styles from './Assets.module.css'

type AssetTab = 'agents' | 'skills' | 'mcps' | 'plugins'
type AssetKind = 'skill' | 'mcp' | 'agent'

interface MarketPlugin {
  id: string
  name: string
  description: string
  category: string
}

/** A small curated catalog until a real registry endpoint exists. */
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

interface AssetFormValues {
  name: string
  source?: SkillItem['source']
  transport?: McpServerItem['transport']
  description?: string
  configText?: string
  enabled: boolean
}

function parseConfig(text: string | undefined): Record<string, unknown> | undefined {
  if (text === undefined || text.trim() === '') {
    return undefined
  }
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('配置必须是 JSON 对象')
  }
  return parsed as Record<string, unknown>
}

/** 资产管理页：Agents、Skills、MCPs 与插件市场。 */
export function Assets(): ReactElement {
  const { message } = AntdApp.useApp()
  const [tab, setTab] = useState<AssetTab>('agents')
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [mcps, setMcps] = useState<McpServerItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{
    kind: AssetKind
    id?: string
    values: Partial<AssetFormValues>
  } | null>(null)
  const [form] = Form.useForm<AssetFormValues>()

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
    const values: Partial<AssetFormValues> =
      kind === 'skill'
        ? { source: 'local', enabled: true }
        : kind === 'mcp'
          ? { transport: 'stdio', enabled: true }
          : { enabled: true }
    setEditing({ kind, values })
    form.setFieldsValue({ name: '', configText: '', enabled: true, ...values })
  }

  const openEdit = (kind: AssetKind, item: SkillItem | McpServerItem | AgentItem): void => {
    const config =
      'config' in item && item.config !== null && item.config !== undefined
        ? JSON.stringify(item.config, null, 2)
        : ''
    const values: AssetFormValues = {
      name: item.name,
      enabled: item.enabled,
      configText: config,
      ...(kind === 'skill'
        ? { source: (item as SkillItem).source }
        : kind === 'mcp'
          ? { transport: (item as McpServerItem).transport }
          : { description: (item as AgentItem).description ?? undefined }),
    }
    setEditing({ kind, id: item.id, values })
    form.setFieldsValue(values)
  }

  const submit = async (values: AssetFormValues): Promise<void> => {
    if (editing === null) {
      return
    }
    let config: Record<string, unknown> | undefined
    try {
      config = parseConfig(values.configText)
    } catch {
      message.error('配置 JSON 格式不正确')
      return
    }
    try {
      if (editing.kind === 'skill') {
        const payload = {
          name: values.name,
          source: values.source ?? 'local',
          config,
          enabled: values.enabled,
        }
        if (editing.id === undefined) await api.createSkill(payload)
        else await api.updateSkill(editing.id, payload)
      } else if (editing.kind === 'mcp') {
        const payload = {
          name: values.name,
          transport: values.transport ?? 'stdio',
          config,
          enabled: values.enabled,
        }
        if (editing.id === undefined) await api.createMcpServer(payload)
        else await api.updateMcpServer(editing.id, payload)
      } else {
        const payload = {
          name: values.name,
          description: values.description,
          config,
          enabled: values.enabled,
        }
        if (editing.id === undefined) await api.createAgent(payload)
        else await api.updateAgent(editing.id, payload)
      }
      message.success('已保存')
      setEditing(null)
      form.resetFields()
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (kind: AssetKind, id: string): Promise<void> => {
    try {
      if (kind === 'skill') await api.deleteSkill(id)
      else if (kind === 'mcp') await api.deleteMcpServer(id)
      else await api.deleteAgent(id)
      message.success('已删除')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const toggle = async (kind: AssetKind, id: string, enabled: boolean): Promise<void> => {
    try {
      if (kind === 'skill') await api.updateSkill(id, { enabled })
      else if (kind === 'mcp') await api.updateMcpServer(id, { enabled })
      else await api.updateAgent(id, { enabled })
      await load()
    } catch (caught) {
      message.error(describe(caught))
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
      message.success(`已安装 ${plugin.name}`)
      setTab('plugins')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const uninstallPlugin = async (plugin: MarketPlugin): Promise<void> => {
    const installed = installedPlugins.get(plugin.id)
    if (installed === undefined) {
      return
    }
    try {
      await api.deleteSkill(installed.id)
      message.success(`已卸载 ${plugin.name}`)
      await load()
    } catch (caught) {
      message.error(describe(caught))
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
    <div>
      <div className="page-toolbar">
        <span className="page-hint">共 {total} 项</span>
        <Space wrap>
          <Segmented<AssetTab>
            value={tab}
            onChange={setTab}
            options={[
              { label: 'Agents', value: 'agents' },
              { label: 'Skills', value: 'skills' },
              { label: 'MCPs', value: 'mcps' },
              { label: 'Plugin', value: 'plugins' },
            ]}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>
            刷新
          </Button>
          {tab !== 'plugins' && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() =>
                openCreate(tab === 'skills' ? 'skill' : tab === 'mcps' ? 'mcp' : 'agent')
              }
            >
              新建
            </Button>
          )}
        </Space>
      </div>

      {error !== null && (
        <div className="page-card" style={{ marginBottom: 16, color: 'var(--hola-text-2)' }}>
          {error}
        </div>
      )}

      {tab === 'plugins' && (
        <div className={styles.grid}>
          {PLUGIN_CATALOG.map((plugin) => {
            const installed = installedPlugins.get(plugin.id)
            return (
              <article className={styles.card} key={plugin.id}>
                <header className={styles.cardHead}>
                  <Typography.Text strong>{plugin.name}</Typography.Text>
                  <Tag variant="filled">{plugin.category}</Tag>
                </header>
                <p className={styles.description}>{plugin.description}</p>
                <footer className={styles.cardFoot}>
                  <Tag color={installed === undefined ? undefined : 'success'} variant="filled">
                    {installed === undefined ? '未安装' : '已安装'}
                  </Tag>
                  {installed === undefined ? (
                    <Button size="small" type="primary" onClick={() => void installPlugin(plugin)}>
                      安装
                    </Button>
                  ) : (
                    <Popconfirm
                      title={`卸载 ${plugin.name}？`}
                      onConfirm={() => void uninstallPlugin(plugin)}
                    >
                      <Button size="small" danger>
                        卸载
                      </Button>
                    </Popconfirm>
                  )}
                </footer>
              </article>
            )
          })}
        </div>
      )}
      {tab === 'skills' && (
        <AssetGrid
          items={skills.map((item) => ({
            id: item.id,
            name: item.name,
            meta: item.source,
            description: item.config === null ? '' : JSON.stringify(item.config),
            enabled: item.enabled,
            kind: 'skill',
          }))}
          onEdit={(id) => {
            const item = skills.find((row) => row.id === id)
            if (item !== undefined) openEdit('skill', item)
          }}
          onDelete={(id) => void remove('skill', id)}
          onToggle={(id, enabled) => void toggle('skill', id, enabled)}
        />
      )}
      {tab === 'mcps' && (
        <AssetGrid
          items={mcps.map((item) => ({
            id: item.id,
            name: item.name,
            meta: item.transport,
            description: item.config === null ? '' : JSON.stringify(item.config),
            enabled: item.enabled,
            kind: 'mcp',
          }))}
          onEdit={(id) => {
            const item = mcps.find((row) => row.id === id)
            if (item !== undefined) openEdit('mcp', item)
          }}
          onDelete={(id) => void remove('mcp', id)}
          onToggle={(id, enabled) => void toggle('mcp', id, enabled)}
        />
      )}
      {tab === 'agents' && (
        <AssetGrid
          items={agents.map((item) => ({
            id: item.id,
            name: item.name,
            meta: 'preset',
            description:
              item.description ?? (item.config === null ? '' : JSON.stringify(item.config)),
            enabled: item.enabled,
            kind: 'agent',
          }))}
          onEdit={(id) => {
            const item = agents.find((row) => row.id === id)
            if (item !== undefined) openEdit('agent', item)
          }}
          onDelete={(id) => void remove('agent', id)}
          onToggle={(id, enabled) => void toggle('agent', id, enabled)}
        />
      )}

      <Modal
        title={editing?.id === undefined ? '新建资产' : '编辑资产'}
        open={editing !== null}
        okText="保存"
        cancelText="取消"
        onCancel={() => setEditing(null)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form<AssetFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void submit(values)}
        >
          <Form.Item label="名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input maxLength={128} />
          </Form.Item>
          {editing?.kind === 'skill' && (
            <Form.Item label="来源" name="source">
              <Select
                options={[
                  { value: 'local', label: '本地' },
                  { value: 'builtin', label: '内置' },
                  { value: 'registry', label: '仓库' },
                ]}
              />
            </Form.Item>
          )}
          {editing?.kind === 'mcp' && (
            <Form.Item label="传输方式" name="transport">
              <Select
                options={[
                  { value: 'stdio', label: 'stdio' },
                  { value: 'http', label: 'HTTP' },
                  { value: 'sse', label: 'SSE' },
                ]}
              />
            </Form.Item>
          )}
          {editing?.kind === 'agent' && (
            <Form.Item label="说明" name="description">
              <Input maxLength={255} placeholder="一句话描述这个成员" />
            </Form.Item>
          )}
          <Form.Item label="配置（JSON）" name="configText">
            <Input.TextArea
              rows={5}
              placeholder={'{\n  "command": "npx",\n  "args": ["-y", "server"]\n}'}
              className={styles.code}
            />
          </Form.Item>
          <Form.Item label="启用" name="enabled" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

function AssetGrid(props: {
  items: Array<{
    id: string
    name: string
    meta: string
    description: string
    enabled: boolean
    kind: AssetKind
  }>
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onToggle: (id: string, enabled: boolean) => void
}): ReactElement {
  if (props.items.length === 0) {
    return (
      <div className="page-card">
        <Empty description="还没有资产，点击右上角“新建”。" />
      </div>
    )
  }

  return (
    <div className={styles.grid}>
      {props.items.map((item) => (
        <article className={styles.card} key={item.id}>
          <header className={styles.cardHead}>
            <Typography.Text strong>{item.name}</Typography.Text>
            <Tag variant="filled">{item.meta}</Tag>
          </header>
          <p className={styles.description}>
            {item.description === '' ? '无配置' : item.description}
          </p>
          <footer className={styles.cardFoot}>
            <Switch
              size="small"
              checked={item.enabled}
              onChange={(checked) => props.onToggle(item.id, checked)}
              aria-label="启用"
            />
            <Space size={2}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label="编辑"
                onClick={() => props.onEdit(item.id)}
              />
              <Popconfirm title="删除该资产？" onConfirm={() => props.onDelete(item.id)}>
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label="删除"
                />
              </Popconfirm>
            </Space>
          </footer>
        </article>
      ))}
    </div>
  )
}
