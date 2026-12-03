/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  App as AntdApp,
} from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import './Users.css'

import { api, type RoleItem, type UserItem } from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'
import { formatDate } from '../../widgets/libs/format-date'

const PAGE_SIZE = 20

export function Users(props: { token: string }) {
  const { message } = AntdApp.useApp()
  const [users, setUsers] = useState<UserItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'active' | 'disabled' | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    api
      .listUsers(props.token, {
        query: search === '' ? undefined : search,
        status,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((result) => {
        if (cancelled) {
          return
        }
        setUsers(result.items)
        setTotal(result.total)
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

  useEffect(() => {
    api
      .listRoles(props.token)
      .then((all) => setRoles(all.filter((role) => role.scope !== 'manager')))
      .catch((caught: unknown) => setError(describe(caught)))
  }, [props.token])

  const refresh = () => setReloadKey((value) => value + 1)

  const toggleStatus = async (user: UserItem) => {
    setError(null)
    try {
      const next = user.status === 'active' ? 'disabled' : 'active'
      await api.updateUserStatus(props.token, user.id, next)
      message.success(`已${next === 'active' ? '启用' : '禁用'} ${user.displayName}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const openRoles = (user: UserItem) => {
    setEditing(user)
    setSelectedRoles(user.roles)
    setError(null)
  }

  const saveRoles = async () => {
    if (editing === null) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.setUserRoles(props.token, editing.id, selectedRoles)
      message.success('角色已更新')
      setEditing(null)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableColumnsType<UserItem> = [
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
      render: (value: UserItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'error'}>
          {value === 'active' ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      title: '角色',
      dataIndex: 'roles',
      render: (value: string[]) =>
        value.length === 0 ? (
          <Typography.Text type="secondary">无</Typography.Text>
        ) : (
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
      title: '注册时间',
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
    <div className="panel-card">
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          id="users-search"
          name="users-search"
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
          id="users-status"
          value={status}
          placeholder="全部状态"
          allowClear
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
        dataSource={users}
        loading={busy}
        scroll={{ x: 800 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total,
          showSizeChanger: false,
          onChange: setPage,
        }}
      />

      <Modal
        title={editing === null ? '设置角色' : `设置角色 · ${editing.displayName}`}
        open={editing !== null}
        onCancel={() => setEditing(null)}
        onOk={() => void saveRoles()}
        okButtonProps={{ loading: busy }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">
          角色权限由「权限管理 → 角色与权限」定义。
        </Typography.Paragraph>
        <Checkbox.Group
          value={selectedRoles}
          onChange={(values) => setSelectedRoles(values.map(String))}
          options={roles.map((role) => ({
            value: role.code,
            label: `${role.name}（${role.code} · ${role.permissions.length} 项权限）`,
          }))}
        />
      </Modal>
    </div>
  )
}
