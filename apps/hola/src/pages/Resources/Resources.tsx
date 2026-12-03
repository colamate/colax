/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  App as AntdApp,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  type TableProps,
} from 'antd'
import { EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'

import { api, type ProjectItem, type ResourceItem } from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'

interface ResourceFormValues {
  name: string
  kind: ResourceItem['kind']
  location: string
  description?: string
  projectId?: string
}

const KIND_LABELS: Record<ResourceItem['kind'], string> = {
  file: '文件',
  link: '链接',
  note: '笔记',
}

export function Resources(): ReactElement {
  const { message } = AntdApp.useApp()
  const [resources, setResources] = useState<ResourceItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [kind, setKind] = useState<ResourceItem['kind'] | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<ResourceItem | null | undefined>(undefined)
  const [form] = Form.useForm<ResourceFormValues>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [resourceResult, projectResult] = await Promise.all([
        api.listResources({ kind }),
        api.listProjects(),
      ])
      setResources(resourceResult.resources)
      setProjects(projectResult.projects)
    } catch (caught) {
      message.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [kind, message])

  useEffect(() => {
    void load()
  }, [load])

  const projectName = useMemo(() => {
    const map = new Map(projects.map((project) => [project.id, project.name]))
    return (id: string | null): string => (id === null ? '—' : (map.get(id) ?? '已删除'))
  }, [projects])

  const openEditor = (resource: ResourceItem | null): void => {
    setEditing(resource)
    form.setFieldsValue(
      resource === null
        ? { name: '', kind: 'file', location: '', description: '' }
        : {
            name: resource.name,
            kind: resource.kind,
            location: resource.location,
            description: resource.description ?? '',
            projectId: resource.projectId ?? undefined,
          },
    )
  }

  const submit = async (values: ResourceFormValues): Promise<void> => {
    const payload = { ...values, projectId: values.projectId ?? null }
    try {
      if (editing === null || editing === undefined) await api.createResource(payload)
      else await api.updateResource(editing.id, payload)
      message.success('已保存')
      setEditing(undefined)
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (resource: ResourceItem): Promise<void> => {
    try {
      await api.deleteResource(resource.id)
      message.success('资源已删除')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const columns: TableProps<ResourceItem>['columns'] = [
    {
      title: '资源',
      key: 'name',
      render: (_, row) => (
        <div>
          <Typography.Text strong>{row.name}</Typography.Text>
          <div style={{ color: 'var(--hola-text-2)', fontSize: 12 }}>{row.description ?? '—'}</div>
        </div>
      ),
    },
    {
      title: '类型',
      dataIndex: 'kind',
      width: 90,
      render: (value: ResourceItem['kind']) => <Tag variant="filled">{KIND_LABELS[value]}</Tag>,
    },
    {
      title: '位置',
      dataIndex: 'location',
      render: (value: string) => (
        <Typography.Text code style={{ fontSize: 12 }}>
          {value}
        </Typography.Text>
      ),
    },
    {
      title: '项目',
      key: 'project',
      width: 140,
      render: (_, row) => projectName(row.projectId),
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_, row) => (
        <Space size={2}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEditor(row)}>
            编辑
          </Button>
          <Popconfirm title="删除该资源？" onConfirm={() => void remove(row)}>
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
      <div className="page-toolbar">
        <span className="page-hint">共 {resources.length} 个资源</span>
        <Space wrap>
          <Select
            allowClear
            placeholder="全部类型"
            style={{ width: 120 }}
            value={kind}
            onChange={setKind}
            options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建资源
          </Button>
        </Space>
      </div>

      <div className="page-card">
        <Table<ResourceItem>
          rowKey="id"
          loading={loading}
          dataSource={resources}
          columns={columns}
          pagination={false}
          locale={{ emptyText: '还没有资源。' }}
        />
      </div>

      <Modal
        title={editing === null ? '新建资源' : '编辑资源'}
        open={editing !== undefined}
        okText="保存"
        cancelText="取消"
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form<ResourceFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void submit(values)}
        >
          <Form.Item label="名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input maxLength={128} />
          </Form.Item>
          <Space size={12} style={{ width: '100%' }} align="start">
            <Form.Item label="类型" name="kind" style={{ width: 120 }}>
              <Select
                options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
            <Form.Item label="项目" name="projectId" style={{ width: 200 }}>
              <Select
                allowClear
                placeholder="未归项目"
                options={projects.map((project) => ({ value: project.id, label: project.name }))}
              />
            </Form.Item>
          </Space>
          <Form.Item
            label="位置"
            name="location"
            rules={[{ required: true, message: '请输入路径或链接' }]}
          >
            <Input placeholder="绝对路径或 https:// 链接" maxLength={1024} />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
