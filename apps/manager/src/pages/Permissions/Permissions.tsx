/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useState } from 'react'
import {
  Alert,
  App as AntdApp,
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import './Permissions.css'

import {
  api,
  type ManagerItem,
  type PermissionItem,
  type RoleDraft,
  type RoleItem,
} from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'
import { formatDate } from '../../widgets/libs/format-date'

const PAGE_SIZE = 20

function scopeLabel(scope: RoleItem['scope']): string {
  return scope === 'user' ? '注册用户' : scope === 'manager' ? '管理端' : '通用'
}

export function Permissions(props: { token: string }) {
  return (
    <div className="panel-card">
      <Tabs
        defaultActiveKey="roles"
        items={[
          {
            key: 'roles',
            label: '角色与权限',
            children: <RolesPanel token={props.token} />,
          },
          {
            key: 'managers',
            label: '管理员账号',
            children: <ManagersPanel token={props.token} />,
          },
        ]}
      />
    </div>
  )
}

function RolesPanel(props: { token: string }) {
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<RoleDraft>()
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [permissions, setPermissions] = useState<PermissionItem[]>([])
  const [scope, setScope] = useState<RoleItem['scope'] | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<RoleItem | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = () => setReloadKey((value) => value + 1)

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    Promise.all([api.listRoles(props.token, scope), api.listPermissions(props.token)])
      .then(([roleList, permissionList]) => {
        if (cancelled) {
          return
        }
        setRoles(roleList)
        setPermissions(permissionList)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(describe(caught))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBusy(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [props.token, scope, reloadKey])

  const openCreate = () => {
    setCreating(true)
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ scope: 'both', permissionCodes: [], code: '', name: '', description: '' })
  }

  const openEdit = (role: RoleItem) => {
    setCreating(false)
    setEditing(role)
    form.setFieldsValue({
      code: role.code,
      name: role.name,
      description: role.description ?? '',
      scope: role.scope,
      permissionCodes: role.permissions,
    })
  }

  const close = () => {
    setCreating(false)
    setEditing(null)
  }

  const save = async (draft: RoleDraft) => {
    setBusy(true)
    setError(null)
    try {
      if (creating) {
        await api.createRole(props.token, draft)
        message.success(`角色 ${draft.code} 已创建`)
      } else if (editing !== null) {
        await api.updateRole(props.token, editing.code, {
          name: draft.name,
          description: draft.description,
          permissionCodes: draft.permissionCodes,
        })
        message.success('角色已更新')
      }
      close()
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (role: RoleItem) => {
    setBusy(true)
    setError(null)
    try {
      await api.deleteRole(props.token, role.code)
      message.success(`角色 ${role.code} 已删除`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableColumnsType<RoleItem> = [
    {
      title: '标识',
      dataIndex: 'code',
      render: (value: string, record) => (
        <Space size={4}>
          <Typography.Text code>{value}</Typography.Text>
          {record.builtIn && <Tag variant="filled">内置</Tag>}
        </Space>
      ),
    },
    {
      title: '名称',
      dataIndex: 'name',
      render: (value: string, record) => (
        <div>
          <div>{value}</div>
          {record.description !== null && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {record.description}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: '范围',
      dataIndex: 'scope',
      render: (value: RoleItem['scope']) => <Tag color="blue">{scopeLabel(value)}</Tag>,
    },
    {
      title: '权限',
      dataIndex: 'permissions',
      render: (value: string[]) => `${value.length} 项`,
    },
    {
      title: '使用量',
      key: 'usage',
      render: (_, record) => (
        <Typography.Text type="secondary">
          用户 {record.userCount} · 管理员 {record.managerCount}
        </Typography.Text>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            {record.builtIn ? '查看' : '编辑'}
          </Button>
          {!record.builtIn && (
            <Popconfirm
              title="删除角色"
              description={`确认删除「${record.name}」？此操作不可撤销。`}
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => void remove(record)}
            >
              <Button type="link" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Space wrap style={{ marginBottom: 16 }}>
        <Select<RoleItem['scope'] | undefined>
          id="role-scope"
          value={scope}
          allowClear
          placeholder="全部范围"
          style={{ width: 160 }}
          onChange={(value) => setScope(value)}
          options={[
            { value: 'user', label: '注册用户' },
            { value: 'manager', label: '管理端' },
            { value: 'both', label: '通用' },
          ]}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新建角色
        </Button>
        <Button icon={<ReloadOutlined />} loading={busy} onClick={refresh}>
          刷新
        </Button>
      </Space>

      {error !== null && (
        <Alert
          type="error"
          showIcon
          message={error}
          closable
          onClose={() => setError(null)}
          style={{ marginBottom: 16 }}
        />
      )}

      <Table
        rowKey="code"
        columns={columns}
        dataSource={roles}
        loading={busy}
        scroll={{ x: 860 }}
        pagination={false}
      />

      <Modal
        title={creating ? '新建角色' : `编辑角色 · ${editing?.code ?? ''}`}
        open={creating || editing !== null}
        onCancel={close}
        onOk={() => form.submit()}
        okText="保存"
        okButtonProps={{ loading: busy }}
        width={640}
        forceRender
      >
        <Form<RoleDraft>
          form={form}
          layout="vertical"
          onFinish={(draft) => void save(draft)}
          initialValues={{ scope: 'both', permissionCodes: [] }}
        >
          <Form.Item
            label="标识"
            name="code"
            rules={[{ required: true, pattern: /^[a-z][a-z0-9_]*$/ }]}
          >
            <Input autoComplete="off" disabled={!creating} placeholder="例如 content_editor" />
          </Form.Item>
          <Form.Item label="名称" name="name" rules={[{ required: true }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="范围" name="scope" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'user', label: '注册用户' },
                { value: 'manager', label: '管理端' },
                { value: 'both', label: '通用' },
              ]}
            />
          </Form.Item>
          <div className="form-label">权限</div>
          <Form.Item name="permissionCodes">
            <Checkbox.Group
              disabled={editing?.builtIn === true}
              options={permissions.map((permission) => ({
                value: permission.code,
                label: `${permission.name}（${permission.code}）`,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

interface ManagerDraft {
  email: string
  password: string
  displayName: string
  roleCodes: string[]
}

function ManagersPanel(props: { token: string }) {
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<ManagerDraft>()
  const [managers, setManagers] = useState<ManagerItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'active' | 'disabled' | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<ManagerItem | null>(null)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const refresh = () => setReloadKey((value) => value + 1)

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    Promise.all([
      api.listManagers(props.token, {
        query: search === '' ? undefined : search,
        status,
        page,
        pageSize: PAGE_SIZE,
      }),
      api.listRoles(props.token),
    ])
      .then(([result, roleList]) => {
        if (cancelled) {
          return
        }
        setManagers(result.items)
        setTotal(result.total)
        setRoles(roleList.filter((role) => role.scope !== 'user'))
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(describe(caught))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBusy(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [props.token, search, status, page, reloadKey])

  const roleOptions = roles.map((role) => ({
    value: role.code,
    label: `${role.name}（${role.code} · ${role.permissions.length} 项权限）`,
  }))

  const openCreate = () => {
    setCreating(true)
    form.resetFields()
    form.setFieldsValue({ roleCodes: [] })
  }

  const create = async (draft: ManagerDraft) => {
    setBusy(true)
    setError(null)
    try {
      await api.createManager(props.token, draft)
      message.success(`管理员 ${draft.email} 已创建`)
      setCreating(false)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async (manager: ManagerItem) => {
    setError(null)
    try {
      const next = manager.status === 'active' ? 'disabled' : 'active'
      await api.updateManagerStatus(props.token, manager.id, next)
      message.success(`已${next === 'active' ? '启用' : '禁用'} ${manager.displayName}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const openRoles = (manager: ManagerItem) => {
    setEditing(manager)
    setSelectedRoles(manager.roles)
  }

  const saveRoles = async () => {
    if (editing === null) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.setManagerRoles(props.token, editing.id, selectedRoles)
      message.success('角色已更新')
      setEditing(null)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableColumnsType<ManagerItem> = [
    {
      title: '邮箱',
      dataIndex: 'email',
      render: (value: string) => (
        <Typography.Text code copyable>
          {value}
        </Typography.Text>
      ),
    },
    { title: '名称', dataIndex: 'displayName' },
    {
      title: '状态',
      dataIndex: 'status',
      render: (value: ManagerItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'error'}>
          {value === 'active' ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      title: '角色',
      dataIndex: 'roles',
      render: (value: string[]) => (
        <Space size={4} wrap>
          {value.map((role) => (
            <Tag key={role} variant="filled">
              {role}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      render: (value: string) => (
        <Typography.Text type="secondary">{formatDate(value)}</Typography.Text>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openRoles(record)}>
            角色
          </Button>
          <Button
            type="link"
            size="small"
            danger={record.status === 'active'}
            onClick={() => void toggleStatus(record)}
          >
            {record.status === 'active' ? '禁用' : '启用'}
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          id="managers-search"
          name="managers-search"
          allowClear
          placeholder="搜索邮箱或名称"
          value={input}
          onChange={(event) => {
            setInput(event.target.value)
            setPage(1)
          }}
          style={{ width: 260 }}
        />
        <Select<'active' | 'disabled' | undefined>
          id="managers-status"
          value={status}
          allowClear
          placeholder="全部状态"
          style={{ width: 140 }}
          onChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
          options={[
            { value: 'active', label: '启用' },
            { value: 'disabled', label: '禁用' },
          ]}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新建管理员
        </Button>
        <Button icon={<ReloadOutlined />} loading={busy} onClick={refresh}>
          刷新
        </Button>
      </Space>

      {error !== null && (
        <Alert
          type="error"
          showIcon
          message={error}
          closable
          onClose={() => setError(null)}
          style={{ marginBottom: 16 }}
        />
      )}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={managers}
        loading={busy}
        scroll={{ x: 860 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total,
          showSizeChanger: false,
          onChange: setPage,
        }}
      />

      <Modal
        title="新建管理员"
        open={creating}
        onCancel={() => setCreating(false)}
        onOk={() => form.submit()}
        okText="创建"
        okButtonProps={{ loading: busy }}
        forceRender
      >
        <Form<ManagerDraft>
          form={form}
          layout="vertical"
          onFinish={(draft) => void create(draft)}
          initialValues={{ roleCodes: [] }}
        >
          <Form.Item label="邮箱" name="email" rules={[{ required: true, type: 'email' }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="名称" name="displayName" rules={[{ required: true }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="初始密码（至少 8 位）"
            name="password"
            rules={[{ required: true, min: 8 }]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <div className="form-label">角色</div>
          <Form.Item name="roleCodes">
            <Checkbox.Group options={roleOptions} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editing === null ? '设置角色' : `设置角色 · ${editing.displayName}`}
        open={editing !== null}
        onCancel={() => setEditing(null)}
        onOk={() => void saveRoles()}
        okText="保存"
        okButtonProps={{ loading: busy }}
      >
        <Checkbox.Group
          value={selectedRoles}
          onChange={(values) => setSelectedRoles(values.map(String))}
          options={roleOptions}
        />
      </Modal>
    </div>
  )
}
