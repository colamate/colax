/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  App as AntdApp,
  Avatar,
  Button,
  Card,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  ApiOutlined,
  AppstoreOutlined,
  BlockOutlined,
  DeleteOutlined,
  EditOutlined,
  LogoutOutlined,
  PlusOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { api, type Account, type ProviderDraft, type ProviderItem } from '../../widgets/apis/client'
import { type Density, type Preferences, type ThemeMode } from '../../widgets/constants/preferences'
import { describe } from '../../widgets/libs/describe-error'
import styles from './Sessions.module.css'

/** 设置抽屉的五个分区。 */
export type SettingsTab = 'account' | 'appearance' | 'providers' | 'extensions' | 'programs'

interface ProviderFormValues {
  kind: ProviderItem['kind']
  label: string
  baseUrl?: string
  model?: string
  apiKey?: string
  contextWindow?: number | null
  maxOutput?: number | null
  reasoning: boolean
  priority: number
  isDefault: boolean
  enabled: boolean
}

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
 * 应用设置抽屉：用户中心、外观、供应商、扩展入口与预留程序。
 * 扩展管理本身在独立抽屉中打开，避免设置面板过深。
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
    <Drawer
      title="设置"
      open={props.open}
      size={Math.min(760, window.innerWidth)}
      onClose={props.onClose}
      styles={{ body: { paddingTop: 8 } }}
      destroyOnHidden={false}
    >
      <Tabs
        tabPlacement="start"
        activeKey={props.tab}
        onChange={(key) => props.onTabChange(key as SettingsTab)}
        items={[
          {
            key: 'account',
            label: '用户中心',
            icon: <UserOutlined />,
            children: (
              <AccountPanel
                account={props.account}
                email={props.email}
                onSignOut={props.onSignOut}
              />
            ),
          },
          {
            key: 'appearance',
            label: '外观和主题',
            children: (
              <AppearancePanel
                preferences={props.preferences}
                onChange={props.onPreferencesChange}
              />
            ),
          },
          {
            key: 'providers',
            label: '供应商',
            icon: <ApiOutlined />,
            children: <ProviderPanel />,
          },
          {
            key: 'extensions',
            label: '扩展',
            icon: <AppstoreOutlined />,
            children: <ExtensionsPanel onOpenAssets={props.onOpenAssets} />,
          },
          {
            key: 'programs',
            label: '程序',
            icon: <BlockOutlined />,
            children: <ProgramsPanel />,
          },
        ]}
      />
    </Drawer>
  )
}

function AccountPanel(props: {
  account: Account | null
  email: string
  onSignOut(): void
}): ReactElement {
  const name = props.account?.displayName ?? 'Hola 用户'
  return (
    <div className={styles.panel}>
      <div className={styles.accountHead}>
        <Avatar size={56} icon={<UserOutlined />} />
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {name}
          </Typography.Title>
          <Typography.Text type="secondary">{props.email}</Typography.Text>
        </div>
      </div>
      <Card size="small" className={styles.metaCard}>
        <MetaRow label="用户 ID" value={props.account?.id ?? '—'} code />
        <MetaRow label="账号状态" value={props.account?.status === 'active' ? '正常' : '已停用'} />
        <MetaRow
          label="注册时间"
          value={
            props.account === null ? '—' : new Date(props.account.createdAt).toLocaleString('zh-CN')
          }
        />
      </Card>
      <Popconfirm title="退出登录？" okText="退出" cancelText="取消" onConfirm={props.onSignOut}>
        <Button danger icon={<LogoutOutlined />} block>
          退出登录
        </Button>
      </Popconfirm>
    </div>
  )
}

function AppearancePanel(props: {
  preferences: Preferences
  onChange(next: Preferences): void
}): ReactElement {
  const { preferences } = props
  return (
    <div className={styles.panel}>
      <section className={styles.panelSection}>
        <Typography.Text strong>主题</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 10px' }}>
          跟随系统会随操作系统自动切换明暗。
        </Typography.Paragraph>
        <Segmented<ThemeMode>
          block
          value={preferences.themeMode}
          onChange={(themeMode) => props.onChange({ ...preferences, themeMode })}
          options={[
            { label: '明亮模式', value: 'light' },
            { label: '暗黑模式', value: 'dark' },
            { label: '跟随系统', value: 'system' },
          ]}
        />
      </section>
      <Divider />
      <section className={styles.panelSection}>
        <Typography.Text strong>布局</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 10px' }}>
          调整控件高度与留白，长列表更适合紧凑布局。
        </Typography.Paragraph>
        <Segmented<Density>
          block
          value={preferences.density}
          onChange={(density) => props.onChange({ ...preferences, density })}
          options={[
            { label: '紧凑', value: 'compact' },
            { label: '标准', value: 'standard' },
            { label: '宽松', value: 'relaxed' },
          ]}
        />
      </section>
      <Divider />
      <section className={styles.panelSection}>
        <Typography.Text strong>预览</Typography.Text>
        <div className={styles.appearancePreview}>
          <div className={styles.previewSidebar} />
          <div className={styles.previewBody}>
            <div className={styles.previewLine} />
            <div className={styles.previewLineShort} />
            <div className={styles.previewBubble} />
          </div>
        </div>
      </section>
    </div>
  )
}

function ExtensionsPanel(props: { onOpenAssets(): void }): ReactElement {
  return (
    <div className={styles.panel}>
      <Typography.Paragraph type="secondary">
        管理 Agents（角色）、Skills（技能）、MCP
        服务和插件市场。扩展会在新会话或下一次模型调用时生效。
      </Typography.Paragraph>
      <Card size="small" className={styles.metaCard}>
        <div className={styles.extensionRow}>
          <Avatar shape="square" icon={<AppstoreOutlined />} />
          <div className={styles.extensionText}>
            <Typography.Text strong>资产管理</Typography.Text>
            <Typography.Text type="secondary">
              安装、启停与配置 Agents / Skills / MCPs / Plugin
            </Typography.Text>
          </div>
          <Button type="primary" onClick={props.onOpenAssets}>
            打开
          </Button>
        </div>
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
    <div className={styles.panel}>
      <Typography.Paragraph type="secondary">
        程序会把第三方服务接入 Hola 的对话能力。以下入口为下一阶段规划，当前版本暂未开放。
      </Typography.Paragraph>
      <List
        dataSource={programs}
        renderItem={(item) => (
          <List.Item
            actions={[
              <Tag key="soon" variant="filled">
                敬请期待
              </Tag>,
            ]}
          >
            <List.Item.Meta title={item.name} description={item.description} />
          </List.Item>
        )}
      />
    </div>
  )
}

function ProviderPanel(): ReactElement {
  const { message } = AntdApp.useApp()
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<ProviderItem | null | undefined>(undefined)
  const [form] = Form.useForm<ProviderFormValues>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await api.listProviders()
      setProviders(result.providers)
    } catch (caught) {
      message.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [message])

  useEffect(() => {
    void load()
  }, [load])

  const openEditor = (provider: ProviderItem | null): void => {
    setEditing(provider)
    form.setFieldsValue(
      provider === null
        ? {
            kind: 'openai',
            label: '',
            baseUrl: '',
            model: '',
            apiKey: '',
            contextWindow: 131072,
            maxOutput: 8192,
            reasoning: false,
            priority: 0,
            isDefault: providers.length === 0,
            enabled: true,
          }
        : {
            kind: provider.kind,
            label: provider.label,
            baseUrl: provider.baseUrl ?? '',
            model: provider.model ?? '',
            apiKey: '',
            contextWindow: provider.contextWindow,
            maxOutput: provider.maxOutput,
            reasoning: provider.reasoning,
            priority: provider.priority,
            isDefault: provider.isDefault,
            enabled: provider.enabled,
          },
    )
  }

  const submit = async (values: ProviderFormValues): Promise<void> => {
    const draft: ProviderDraft = {
      kind: values.kind,
      label: values.label.trim(),
      baseUrl: values.baseUrl?.trim() === '' ? null : values.baseUrl?.trim(),
      model: values.model?.trim() === '' ? null : values.model?.trim(),
      apiKey: values.apiKey === undefined || values.apiKey === '' ? undefined : values.apiKey,
      contextWindow: values.contextWindow ?? null,
      maxOutput: values.maxOutput ?? null,
      reasoning: values.reasoning,
      priority: values.priority,
      isDefault: values.isDefault,
      enabled: values.enabled,
    }
    try {
      if (editing === null || editing === undefined) {
        await api.createProvider(draft)
      } else {
        await api.updateProvider(editing.id, draft)
      }
      message.success('供应商已保存')
      setEditing(undefined)
      form.resetFields()
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const toggle = async (provider: ProviderItem, enabled: boolean): Promise<void> => {
    try {
      await api.updateProvider(provider.id, { enabled })
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const makeDefault = async (provider: ProviderItem): Promise<void> => {
    try {
      await api.updateProvider(provider.id, { isDefault: true, enabled: true })
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (provider: ProviderItem): Promise<void> => {
    try {
      await api.deleteProvider(provider.id)
      message.success('供应商已删除')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.panelToolbar}>
        <div>
          <Typography.Text strong>模型供应商</Typography.Text>
          <div className={styles.hint}>
            对接 OpenAI 兼容接口；密钥只写不读，默认供应商会用于新会话。
          </div>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
          添加
        </Button>
      </div>

      {providers.length === 0 ? (
        <Empty
          description="还没有供应商，默认使用 Server 环境变量中的模型路由。"
          style={{ marginTop: 32 }}
        />
      ) : (
        <Space orientation="vertical" size={10} style={{ width: '100%' }}>
          {providers.map((provider) => (
            <Card key={provider.id} size="small" loading={loading && providers.length === 0}>
              <div className={styles.providerHead}>
                <div className={styles.providerTitle}>
                  <Typography.Text strong>{provider.label}</Typography.Text>
                  <Tag variant="filled">{KIND_LABELS[provider.kind]}</Tag>
                  {provider.isDefault && (
                    <Tag color="blue" variant="filled">
                      默认
                    </Tag>
                  )}
                  {!provider.enabled && <Tag variant="filled">已停用</Tag>}
                </div>
                <Space size={2}>
                  <Tooltip title="设为默认">
                    <Button
                      type="text"
                      size="small"
                      disabled={provider.isDefault}
                      onClick={() => void makeDefault(provider)}
                    >
                      默认
                    </Button>
                  </Tooltip>
                  <Button
                    type="text"
                    size="small"
                    icon={<EditOutlined />}
                    aria-label="编辑供应商"
                    onClick={() => openEditor(provider)}
                  />
                  <Popconfirm title="删除该供应商？" onConfirm={() => void remove(provider)}>
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label="删除供应商"
                    />
                  </Popconfirm>
                  <Switch
                    size="small"
                    checked={provider.enabled}
                    onChange={(checked) => void toggle(provider, checked)}
                    aria-label="启用供应商"
                  />
                </Space>
              </div>
              <div className={styles.providerMeta}>
                <span>模型：{provider.model ?? '跟随环境默认'}</span>
                <span>上下文：{provider.contextWindow ?? '继承'}</span>
                <span>最大输出：{provider.maxOutput ?? '继承'}</span>
                <span>推理：{provider.reasoning ? '已开启' : '关闭'}</span>
                <span>优先级：{provider.priority}</span>
                <span>密钥：{provider.hasApiKey ? '已保存' : '未设置'}</span>
              </div>
              {provider.baseUrl !== null && (
                <Typography.Text code className={styles.providerUrl}>
                  {provider.baseUrl}
                </Typography.Text>
              )}
            </Card>
          ))}
        </Space>
      )}

      <Modal
        title={editing === null || editing === undefined ? '添加供应商' : '编辑供应商'}
        open={editing !== undefined}
        okText="保存"
        cancelText="取消"
        width={620}
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form<ProviderFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void submit(values)}
        >
          <div className={styles.formGrid}>
            <Form.Item
              label="名称"
              name="label"
              rules={[{ required: true, message: '请输入名称' }]}
            >
              <Input maxLength={128} placeholder="例如：DeepSeek 官方" />
            </Form.Item>
            <Form.Item label="类型" name="kind">
              <Select options={KIND_OPTIONS} />
            </Form.Item>
          </div>
          <Form.Item label="Base URL" name="baseUrl">
            <Input placeholder="https://api.deepseek.com/v1" maxLength={512} />
          </Form.Item>
          <div className={styles.formGrid}>
            <Form.Item label="模型" name="model">
              <Input placeholder="deepseek-chat" maxLength={128} />
            </Form.Item>
            <Form.Item
              label="API 密钥"
              name="apiKey"
              extra={
                editing === null || editing === undefined
                  ? '只写存储，保存后不会再显示。'
                  : '留空表示保持现有密钥。'
              }
            >
              <Input.Password placeholder="sk-..." autoComplete="new-password" />
            </Form.Item>
          </div>
          <div className={styles.formGrid}>
            <Form.Item label="上下文长度" name="contextWindow">
              <InputNumber min={1} max={10_000_000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="最大输出" name="maxOutput">
              <InputNumber min={1} max={10_000_000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="优先级" name="priority">
              <InputNumber min={-100} max={100} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className={styles.switchRow}>
            <span>
              <Typography.Text>开启推理</Typography.Text>
              <div className={styles.hint}>模型支持 low / medium / high 推理档位时打开。</div>
            </span>
            <Form.Item name="reasoning" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
          <div className={styles.switchRow}>
            <span>
              <Typography.Text>设为默认</Typography.Text>
              <div className={styles.hint}>同一时间只会有一个默认供应商。</div>
            </span>
            <Form.Item name="isDefault" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
          <div className={styles.switchRow}>
            <Typography.Text>启用</Typography.Text>
            <Form.Item name="enabled" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  )
}

function MetaRow(props: { label: string; value: string; code?: boolean }): ReactElement {
  return (
    <div className={styles.metaRow}>
      <span className={styles.metaLabel}>{props.label}</span>
      {props.code === true ? (
        <Typography.Text code className={styles.metaValue}>
          {props.value}
        </Typography.Text>
      ) : (
        <span className={styles.metaValue}>{props.value}</span>
      )}
    </div>
  )
}
