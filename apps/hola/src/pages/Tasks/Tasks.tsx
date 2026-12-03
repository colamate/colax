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

import { api, type AgentItem, type ProjectItem, type TaskItem } from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'

interface TaskFormValues {
  title: string
  description?: string
  projectId?: string
  assigneeAgentId?: string
  status: TaskItem['status']
  priority: TaskItem['priority']
}

const STATUS_LABELS: Record<TaskItem['status'], string> = {
  todo: '待办',
  doing: '进行中',
  done: '已完成',
  blocked: '受阻',
}

const PRIORITY_LABELS: Record<TaskItem['priority'], string> = {
  low: '低',
  medium: '中',
  high: '高',
}

export function Tasks(): ReactElement {
  const { message } = AntdApp.useApp()
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [status, setStatus] = useState<TaskItem['status'] | undefined>(undefined)
  const [projectId, setProjectId] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<TaskItem | null | undefined>(undefined)
  const [form] = Form.useForm<TaskFormValues>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [taskResult, projectResult, agentResult] = await Promise.all([
        api.listTasks({ status, projectId }),
        api.listProjects(),
        api.listAgents(),
      ])
      setTasks(taskResult.tasks)
      setProjects(projectResult.projects)
      setAgents(agentResult.agents)
    } catch (caught) {
      message.error(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [status, projectId, message])

  useEffect(() => {
    void load()
  }, [load])

  const projectName = useMemo(() => {
    const map = new Map(projects.map((project) => [project.id, project.name]))
    return (id: string | null): string => (id === null ? '—' : (map.get(id) ?? '已删除'))
  }, [projects])

  const agentName = useMemo(() => {
    const map = new Map(agents.map((agent) => [agent.id, agent.name]))
    return (id: string | null): string => (id === null ? '—' : (map.get(id) ?? '已删除'))
  }, [agents])

  const openEditor = (task: TaskItem | null): void => {
    setEditing(task)
    form.setFieldsValue(
      task === null
        ? { title: '', description: '', status: 'todo', priority: 'medium' }
        : {
            title: task.title,
            description: task.description ?? '',
            projectId: task.projectId ?? undefined,
            assigneeAgentId: task.assigneeAgentId ?? undefined,
            status: task.status,
            priority: task.priority,
          },
    )
  }

  const submit = async (values: TaskFormValues): Promise<void> => {
    const payload = {
      title: values.title,
      description: values.description === '' ? undefined : values.description,
      projectId: values.projectId ?? null,
      assigneeAgentId: values.assigneeAgentId ?? null,
      status: values.status,
      priority: values.priority,
    }
    try {
      if (editing === null || editing === undefined) await api.createTask(payload)
      else await api.updateTask(editing.id, payload)
      message.success('已保存')
      setEditing(undefined)
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const changeStatus = async (task: TaskItem, next: TaskItem['status']): Promise<void> => {
    try {
      await api.updateTask(task.id, { status: next })
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (task: TaskItem): Promise<void> => {
    try {
      await api.deleteTask(task.id)
      message.success('任务已删除')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const columns: TableProps<TaskItem>['columns'] = [
    {
      title: '任务',
      key: 'title',
      render: (_, row) => (
        <div>
          <Typography.Text strong>{row.title}</Typography.Text>
          {row.description !== null && row.description !== '' && (
            <div style={{ color: 'var(--hola-text-2)', fontSize: 12 }}>{row.description}</div>
          )}
        </div>
      ),
    },
    {
      title: '项目',
      key: 'project',
      width: 140,
      render: (_, row) => projectName(row.projectId),
    },
    {
      title: '成员',
      key: 'agent',
      width: 140,
      render: (_, row) => agentName(row.assigneeAgentId),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 90,
      render: (value: TaskItem['priority']) => (
        <Tag
          color={value === 'high' ? 'red' : value === 'medium' ? 'gold' : 'default'}
          variant="filled"
        >
          {PRIORITY_LABELS[value]}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 130,
      render: (value: TaskItem['status'], row) => (
        <Select
          size="small"
          value={value}
          style={{ width: 104 }}
          onChange={(next: TaskItem['status']) => void changeStatus(row, next)}
          options={Object.entries(STATUS_LABELS).map(([key, label]) => ({ value: key, label }))}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 130,
      render: (_, row) => (
        <Space size={2}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEditor(row)}>
            编辑
          </Button>
          <Popconfirm title="删除该任务？" onConfirm={() => void remove(row)}>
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
        <span className="page-hint">共 {tasks.length} 个任务</span>
        <Space wrap>
          <Select
            allowClear
            placeholder="全部状态"
            style={{ width: 120 }}
            value={status}
            onChange={setStatus}
            options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="全部项目"
            style={{ width: 160 }}
            value={projectId}
            onChange={setProjectId}
            options={projects.map((project) => ({ value: project.id, label: project.name }))}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建任务
          </Button>
        </Space>
      </div>

      <div className="page-card">
        <Table<TaskItem>
          rowKey="id"
          loading={loading}
          dataSource={tasks}
          columns={columns}
          pagination={false}
          locale={{ emptyText: '还没有任务。' }}
        />
      </div>

      <Modal
        title={editing === null ? '新建任务' : '编辑任务'}
        open={editing !== undefined}
        okText="保存"
        cancelText="取消"
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form<TaskFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void submit(values)}
        >
          <Form.Item label="标题" name="title" rules={[{ required: true, message: '请输入标题' }]}>
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input.TextArea rows={3} maxLength={4000} />
          </Form.Item>
          <Space size={12} style={{ width: '100%' }} align="start">
            <Form.Item label="项目" name="projectId" style={{ width: 200 }}>
              <Select
                allowClear
                placeholder="未归项目"
                options={projects.map((project) => ({ value: project.id, label: project.name }))}
              />
            </Form.Item>
            <Form.Item label="成员" name="assigneeAgentId" style={{ width: 200 }}>
              <Select
                allowClear
                placeholder="未指派"
                options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
              />
            </Form.Item>
          </Space>
          <Space size={12} style={{ width: '100%' }} align="start">
            <Form.Item label="状态" name="status" style={{ width: 140 }}>
              <Select
                options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
            <Form.Item label="优先级" name="priority" style={{ width: 120 }}>
              <Select
                options={Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  )
}
