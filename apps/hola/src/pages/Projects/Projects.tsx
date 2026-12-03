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
  Space,
  Table,
  Tag,
  Typography,
  type TableProps,
} from 'antd'
import { EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { api, type ProjectItem } from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'

interface ProjectFormValues {
  name: string
  path: string
  description?: string
}

export function Projects(): ReactElement {
  const { message } = AntdApp.useApp()
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<ProjectItem | null | undefined>(undefined)
  const [form] = Form.useForm<ProjectFormValues>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await api.listProjects()
      setProjects(result.projects)
    } catch (caught) {
      message.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [message])

  useEffect(() => {
    void load()
  }, [load])

  const openEditor = (project: ProjectItem | null): void => {
    setEditing(project)
    form.setFieldsValue(
      project === null
        ? { name: '', path: '', description: '' }
        : { name: project.name, path: project.path, description: project.description ?? '' },
    )
  }

  const submit = async (values: ProjectFormValues): Promise<void> => {
    try {
      if (editing === null || editing === undefined) {
        await api.createProject(values)
      } else {
        await api.updateProject(editing.id, values)
      }
      message.success('已保存')
      setEditing(undefined)
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const toggleArchive = async (project: ProjectItem): Promise<void> => {
    try {
      await api.updateProject(project.id, {
        status: project.status === 'active' ? 'archived' : 'active',
      })
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (project: ProjectItem): Promise<void> => {
    try {
      await api.deleteProject(project.id)
      message.success('项目已删除')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const columns: TableProps<ProjectItem>['columns'] = [
    {
      title: '项目',
      key: 'name',
      render: (_, row) => (
        <div>
          <Typography.Text strong>{row.name}</Typography.Text>
          <div style={{ color: 'var(--hola-text-2)', fontSize: 12 }}>{row.description ?? '—'}</div>
        </div>
      ),
    },
    {
      title: '目录',
      dataIndex: 'path',
      render: (value: string) => (
        <Typography.Text code style={{ fontSize: 12 }}>
          {value}
        </Typography.Text>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (value: ProjectItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'default'} variant="filled">
          {value === 'active' ? '进行中' : '已归档'}
        </Tag>
      ),
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 170,
      render: (value: string) => (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {new Date(value).toLocaleString()}
        </Typography.Text>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      render: (_, row) => (
        <Space size={2} wrap>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEditor(row)}>
            编辑
          </Button>
          <Button type="link" size="small" onClick={() => void toggleArchive(row)}>
            {row.status === 'active' ? '归档' : '恢复'}
          </Button>
          <Popconfirm title="删除该项目？会话与文件不会被删除。" onConfirm={() => void remove(row)}>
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
        <span className="page-hint">共 {projects.length} 个项目</span>
        <Space>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建项目
          </Button>
        </Space>
      </div>

      <div className="page-card">
        <Table<ProjectItem>
          rowKey="id"
          loading={loading}
          dataSource={projects}
          columns={columns}
          pagination={false}
          locale={{ emptyText: '还没有项目，先添加一个工作目录。' }}
        />
      </div>

      <Modal
        title={editing === null ? '新建项目' : '编辑项目'}
        open={editing !== undefined}
        okText="保存"
        cancelText="取消"
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form<ProjectFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void submit(values)}
        >
          <Form.Item label="名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input maxLength={128} />
          </Form.Item>
          <Form.Item
            label="目录（绝对路径）"
            name="path"
            rules={[{ required: true, message: '请输入绝对路径' }]}
          >
            <Input placeholder="/Users/you/project" maxLength={700} />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
