import {
  Alert,
  App as AntdApp,
  Button,
  Drawer,
  Form,
  Input,
  List,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Typography,
  type TableProps,
} from 'antd'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { EVENT_CATALOG_VERSION } from '../../widgets/constants/catalog'
import { api, type SessionEvent, type SessionItem } from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'
import { platform } from '../../platform'
import styles from './Sessions.module.css'

type StatusFilter = 'all' | 'active' | 'archived'

interface DraftValues {
  title: string
  providerKind?: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  model?: string
}

const PROVIDERS = [
  { label: 'OpenAI', value: 'openai' },
  { label: 'Anthropic', value: 'anthropic' },
  { label: 'DeepSeek', value: 'deepseek' },
  { label: 'Custom', value: 'custom' },
]

export function Sessions(): ReactElement {
  const { message } = AntdApp.useApp()
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [openingHost, setOpeningHost] = useState(false)
  const [events, setEvents] = useState<{ session: SessionItem; rows: SessionEvent[] } | null>(null)
  const [createForm] = Form.useForm<DraftValues>()

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await api.listSessions(filter === 'all' ? undefined : filter)
      setSessions(result.sessions)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    void load()
  }, [load])

  const showEvents = async (session: SessionItem): Promise<void> => {
    try {
      const result = await api.listEvents(session.id)
      setEvents({ session, rows: result.events })
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const openHost = async (): Promise<void> => {
    setOpeningHost(true)
    try {
      const result = await api.ensureHost()
      platform.openUrl(result.host.url)
    } catch (caught) {
      message.error(describe(caught))
    } finally {
      setOpeningHost(false)
    }
  }

  const create = async (values: DraftValues): Promise<void> => {
    try {
      await api.createSession(values)
      setCreating(false)
      createForm.resetFields()
      message.success('会话已创建')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const archive = async (session: SessionItem): Promise<void> => {
    try {
      await api.updateSession(session.id, { status: 'archived' })
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (session: SessionItem): Promise<void> => {
    try {
      await api.deleteSession(session.id)
      message.success('会话已删除')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const columns: TableProps<SessionItem>['columns'] = [
    { title: '标题', dataIndex: 'title', key: 'title' },
    {
      title: '模型',
      key: 'model',
      render: (_, row) => row.model ?? row.providerKind ?? '—',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: SessionItem['status']) => (value === 'active' ? '进行中' : '已归档'),
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      render: (value: string) => new Date(value).toLocaleString(),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, row) => (
        <Space size={4} wrap>
          <Button type="link" size="small" onClick={() => void showEvents(row)}>
            事件
          </Button>
          {row.status === 'active' && (
            <Button type="link" size="small" onClick={() => void archive(row)}>
              归档
            </Button>
          )}
          <Popconfirm title="删除该会话？" onConfirm={() => void remove(row)}>
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        <div className={styles.toolbar}>
          <Segmented<StatusFilter>
            value={filter}
            onChange={setFilter}
            options={[
              { label: '全部', value: 'all' },
              { label: '进行中', value: 'active' },
              { label: '已归档', value: 'archived' },
            ]}
          />
          <Space>
            <Button onClick={() => void load()} loading={loading}>
              刷新
            </Button>
            <Button type="primary" onClick={() => setCreating(true)}>
              新建会话
            </Button>
            <Button onClick={() => void openHost()} loading={openingHost}>
              打开 Harness
            </Button>
          </Space>
        </div>

        {error !== null && <Alert type="error" showIcon message={error} />}

        <Table<SessionItem>
          rowKey="id"
          size="middle"
          loading={loading}
          dataSource={sessions}
          columns={columns}
          pagination={false}
          locale={{ emptyText: '还没有会话，点击“新建会话”开始。' }}
        />

        <Typography.Text type="secondary">
          事件目录版本 v{EVENT_CATALOG_VERSION} · 平台 {platform.name} · API {platform.apiBase}
        </Typography.Text>
      </Space>

      <Modal
        title="新建会话"
        open={creating}
        okText="创建"
        cancelText="取消"
        onCancel={() => setCreating(false)}
        onOk={() => createForm.submit()}
        destroyOnHidden
      >
        <Form<DraftValues>
          form={createForm}
          layout="vertical"
          onFinish={(values) => void create(values)}
        >
          <Form.Item
            label="标题"
            name="title"
            rules={[{ required: true, message: '请输入会话标题' }]}
          >
            <Input placeholder="例如：产品需求整理" maxLength={255} />
          </Form.Item>
          <Form.Item label="服务商" name="providerKind">
            <Select options={PROVIDERS} allowClear placeholder="可选" />
          </Form.Item>
          <Form.Item label="模型" name="model">
            <Input placeholder="可选" maxLength={128} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={events === null ? '会话事件' : `会话事件 · ${events.session.title}`}
        open={events !== null}
        onClose={() => setEvents(null)}
        width={520}
        destroyOnHidden
      >
        <List
          dataSource={events?.rows ?? []}
          locale={{ emptyText: '该会话还没有事件。' }}
          renderItem={(row) => (
            <List.Item>
              <List.Item.Meta
                title={`#${row.seq} ${row.type}`}
                description={new Date(row.createdAt).toLocaleString()}
              />
              <pre className={styles.payload}>{JSON.stringify(row.payload, null, 2)}</pre>
            </List.Item>
          )}
        />
      </Drawer>
    </div>
  )
}
