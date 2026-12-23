/**
 * @name users.tsx
 * @description 用户查询（Ant Design Table/Modal）：检索、启停/黑名单、角色与运营商。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Checkbox,
  Flex,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { OperatorItem } from '@widget/api/interface/hola'
import type { RoleItem } from '@widget/api/interface/roles'
import type { UserItem } from '@widget/api/interface/users'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import { UserDetailDialog } from '@pages/users/UserDetailDialog'
import styles from '@pages/users/users.module.css'

const PAGE_SIZE = 20

/** 用户查询（Ant Design Table/Modal）：检索、启停/黑名单、角色与运营商。 */
export function Users(props: { token: string }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const search = params.get('query')?.trim() ?? ''
  const rawStatus = params.get('status')
  const status: 'active' | 'disabled' | 'all' =
    rawStatus === 'active' || rawStatus === 'disabled' ? rawStatus : 'all'
  const operatorFilter = params.get('operatorId') ?? '__all'
  const page = pageParam(params)
  const [users, setUsers] = useState<UserItem[]>([])
  const [total, setTotal] = useState(0)
  const [input, setInput] = useState(search)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [operators, setOperators] = useState<OperatorItem[]>([])
  const [detailId, setDetailId] = useState<string | null>(null)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])

  useEffect(() => {
    setInput(search)
  }, [search])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (input.trim() !== search) {
        updateQuery({ query: input.trim() === '' ? undefined : input.trim(), page: undefined })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [input, search])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    api
      .listUsers(props.token, {
        query: search === '' ? undefined : search,
        status: status === 'all' ? undefined : status,
        operatorId: operatorFilter === '__all' ? undefined : operatorFilter,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((result) => {
        if (cancelled) return
        setUsers(result.items)
        setTotal(result.total)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, search, status, operatorFilter, page, reloadKey])

  useEffect(() => {
    api
      .listRoles(props.token)
      .then((all) => setRoles(all.filter((role) => role.scope !== 'manager')))
      .catch((caught: unknown) => setError(describe(caught)))
  }, [props.token])

  useEffect(() => {
    api
      .listOperators(props.token, { page: 1, pageSize: 100 })
      .then((result) => setOperators(result.items))
      .catch(() => undefined)
  }, [props.token])

  const refresh = (): void => setReloadKey((value) => value + 1)

  const toggleStatus = async (user: UserItem): Promise<void> => {
    setError(null)
    try {
      const next = user.status === 'active' ? 'disabled' : 'active'
      await api.updateUserStatus(props.token, user.id, next)
      messageApi.success(`已${next === 'active' ? '移出黑名单' : '加入黑名单'} ${user.displayName}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const openRoles = (user: UserItem): void => {
    setEditing(user)
    setSelectedRoles(user.roles)
    setError(null)
  }

  const saveRoles = async (): Promise<void> => {
    if (editing === null) return
    setBusy(true)
    setError(null)
    try {
      await api.setUserRoles(props.token, editing.id, selectedRoles)
      messageApi.success('角色已更新')
      setEditing(null)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableProps<UserItem>['columns'] = [
    {
      title: '邮箱',
      dataIndex: 'email',
      key: 'email',
      render: (value: string) => <span className={styles.email}>{value}</span>,
    },
    { title: '名称', dataIndex: 'displayName', key: 'displayName' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: UserItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'error'}>
          {value === 'active' ? '正常' : '黑名单'}
        </Tag>
      ),
    },
    {
      title: '运营商',
      dataIndex: 'operatorName',
      key: 'operatorName',
      render: (value: string | null) => value ?? '未归属',
    },
    {
      title: '角色',
      dataIndex: 'roles',
      key: 'roles',
      render: (value: string[]) =>
        value.length === 0 ? (
          <Typography.Text type="secondary">无</Typography.Text>
        ) : (
          <Space size={4} wrap>
            {value.map((role) => (
              <Tag key={role}>{role}</Tag>
            ))}
          </Space>
        ),
    },
    {
      title: '注册时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string) => <span className={styles.time}>{formatDate(value)}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      align: 'right',
      render: (_, user) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => setDetailId(user.id)}>
            详情
          </Button>
          <Button type="link" size="small" onClick={() => openRoles(user)}>
            角色
          </Button>
          <Button
            type="link"
            size="small"
            danger={user.status === 'active'}
            onClick={() => void toggleStatus(user)}
          >
            {user.status === 'active' ? '加入黑名单' : '移出黑名单'}
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <Card>
      <Flex vertical gap={16}>
        <Flex wrap gap={8} align="center">
          <Input
            id="users-search"
            name="users-search"
            allowClear
            prefix={<SearchOutlined />}
            className={styles.searchInput}
            placeholder="搜索邮箱或名称"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Select<'active' | 'disabled' | 'all'>
            value={status}
            className={styles.statusSelect}
            onChange={(value) => updateQuery({ status: value, page: undefined })}
            options={[
              { value: 'all', label: '全部状态' },
              { value: 'active', label: '正常' },
              { value: 'disabled', label: '黑名单' },
            ]}
          />
          <Select
            value={operatorFilter}
            className={styles.statusSelect}
            onChange={(value) =>
              updateQuery({
                operatorId: value === '__all' ? undefined : String(value),
                page: undefined,
              })
            }
            options={[
              { value: '__all', label: '全部运营商' },
              ...operators.map((operator) => ({
                value: operator.id,
                label: operator.name,
              })),
            ]}
          />
          <Button icon={<ReloadOutlined />} loading={busy} onClick={refresh}>
            刷新
          </Button>
        </Flex>

        {error !== null && (
          <Alert type="error" showIcon title={error} closable={{ onClose: () => setError(null) }} />
        )}

        <Table<UserItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={columns}
          dataSource={users}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: busy ? '加载中…' : '没有匹配的用户' }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            showTotal: (count) => `共 ${count} 条`,
            onChange: (next) => updateQuery({ page: next === 1 ? undefined : next }),
          }}
        />
      </Flex>

      <Modal
        open={editing !== null}
        title={editing === null ? '设置角色' : `设置角色 · ${editing.displayName}`}
        okText="保存"
        cancelText="取消"
        confirmLoading={busy}
        onOk={() => void saveRoles()}
        onCancel={() => setEditing(null)}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">
          角色权限由「权限管理 → 角色与权限」定义。
        </Typography.Paragraph>
        <Checkbox.Group
          value={selectedRoles}
          onChange={(values) => setSelectedRoles(values as string[])}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {roles.map((role) => (
            <Checkbox key={role.code} value={role.code}>
              {role.name}（{role.code} · {role.permissions.length} 项权限）
            </Checkbox>
          ))}
        </Checkbox.Group>
      </Modal>

      <UserDetailDialog
        token={props.token}
        userId={detailId}
        operators={operators}
        onOpenChange={(open) => {
          if (!open) setDetailId(null)
        }}
        onSaved={refresh}
      />
    </Card>
  )
}
