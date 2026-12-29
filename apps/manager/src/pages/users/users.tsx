/**
 * @name users.tsx
 * @description 用户查询（Ant Design Table/Modal）：检索、启停/黑名单、角色与运营商。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  CheckCircleOutlined,
  CloseOutlined,
  EyeOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  SearchOutlined,
  StopOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Checkbox,
  Input,
  Modal,
  Popconfirm,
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
import { useIsMobile, useMediaQuery } from '@widget/lib/use-media-query'
import { formatDate } from '@widget/lib/format-date'
import { UserDetailDialog } from '@pages/users/UserDetailDialog'
import {
  columnTitle,
  PageToolbar,
  RetryAlert,
  SectionCard,
  TableEmpty,
} from '@widget/module/page-frame/pageFrame'
import styles from '@pages/users/users.module.css'

const PAGE_SIZE = 20

/** 用户查询（Ant Design Table/Modal）：检索、启停/黑名单、角色与运营商。 */
export function Users(props: { token: string }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const mobile = useIsMobile()
  const compact = useMediaQuery('(max-width: 1023px)')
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
  const [pendingId, setPendingId] = useState<string | null>(null)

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
    setPendingId(user.id)
    try {
      const next = user.status === 'active' ? 'disabled' : 'active'
      await api.updateUserStatus(props.token, user.id, next)
      messageApi.success(`已${next === 'active' ? '移出黑名单' : '加入黑名单'} ${user.displayName}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setPendingId(null)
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
      title: columnTitle('邮箱'),
      dataIndex: 'email',
      key: 'email',
      width: 200,
      render: (value: string) => (
        <span className={styles.email} title={value}>
          {value}
        </span>
      ),
    },
    {
      title: columnTitle('名称'),
      dataIndex: 'displayName',
      key: 'displayName',
      width: 140,
      ellipsis: true,
    },
    {
      title: columnTitle('状态'),
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (value: UserItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'error'}>
          {value === 'active' ? '正常' : '黑名单'}
        </Tag>
      ),
    },
    {
      title: columnTitle('运营商'),
      dataIndex: 'operatorName',
      key: 'operatorName',
      width: 90,
      render: (value: string | null) => value ?? '未归属',
    },
    {
      title: columnTitle('角色'),
      dataIndex: 'roles',
      key: 'roles',
      width: 90,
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
      title: columnTitle('注册时间'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      render: (value: string) => <span className={styles.time}>{formatDate(value)}</span>,
    },
    {
      title: columnTitle('操作'),
      key: 'actions',
      width: mobile ? 128 : 280,
      fixed: 'right',
      align: 'right',
      render: (_, user) => {
        const toggleLabel = user.status === 'active' ? '加入黑名单' : '移出黑名单'
        return (
          <Space size={mobile ? 2 : 0}>
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined aria-hidden="true" />}
              aria-label="详情"
              title="详情"
              onClick={() => setDetailId(user.id)}
            >
              {!mobile && '详情'}
            </Button>
            <Button
              type="link"
              size="small"
              icon={<SafetyCertificateOutlined aria-hidden="true" />}
              aria-label="角色"
              title="角色"
              onClick={() => openRoles(user)}
            >
              {!mobile && '角色'}
            </Button>
            <Popconfirm
              title={
                user.status === 'active'
                  ? `将 ${user.displayName} 加入黑名单？`
                  : `将 ${user.displayName} 移出黑名单？`
              }
              description={
                user.status === 'active'
                  ? '加入黑名单后该用户将无法继续使用产品。'
                  : '移出后该用户恢复正常使用。'
              }
              okText={toggleLabel}
              cancelText="取消"
              okButtonProps={{ danger: user.status === 'active' }}
              onConfirm={() => void toggleStatus(user)}
            >
              <Button
                type="link"
                size="small"
                icon={
                  user.status === 'active' ? (
                    <StopOutlined aria-hidden="true" />
                  ) : (
                    <CheckCircleOutlined aria-hidden="true" />
                  )
                }
                aria-label={toggleLabel}
                title={toggleLabel}
                danger={user.status === 'active'}
                loading={pendingId === user.id}
              >
                {!mobile && toggleLabel}
              </Button>
            </Popconfirm>
          </Space>
        )
      },
    },
  ]

  const activeFilterCount =
    (search === '' ? 0 : 1) + (status === 'all' ? 0 : 1) + (operatorFilter === '__all' ? 0 : 1)
  const clearFilters = (): void => {
    updateQuery({ query: undefined, status: undefined, operatorId: undefined, page: undefined })
  }

  return (
    <div className={styles.page} data-table-page>
      <PageToolbar
        collapsible
        activeFilterCount={activeFilterCount}
        filters={
          <>
            <Input
              id="users-search"
              name="users-search"
              allowClear
              prefix={<SearchOutlined aria-hidden="true" />}
              className={styles.searchInput}
              aria-label="搜索用户邮箱或名称"
              placeholder="搜索邮箱或名称"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <Select<'active' | 'disabled' | 'all'>
              value={status}
              aria-label="按用户状态筛选"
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
              aria-label="按运营商筛选用户"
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
          </>
        }
        actions={
          <Button
            type="primary"
            icon={<ReloadOutlined aria-hidden="true" />}
            loading={busy}
            onClick={refresh}
          >
            刷新列表
          </Button>
        }
      />

      {error !== null && (
        <RetryAlert message={error} onRetry={refresh} onClose={() => setError(null)} />
      )}

      <SectionCard
        icon={<UserSwitchOutlined aria-hidden="true" />}
        title="用户列表"
        meta={`共 ${total} 条`}
        fill
      >
        <Table<UserItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={
            compact
              ? columns.filter((col) => col.key === 'email' || col.key === 'actions')
              : columns
          }
          dataSource={users}
          scroll={{ x: compact ? 320 : 1020, y: 1 }}
          locale={{
            emptyText: busy ? (
              '加载中…'
            ) : (
              <TableEmpty
                title="没有匹配的用户"
                hint={activeFilterCount > 0 ? '尝试调整或清空筛选条件' : '暂无用户数据'}
                action={
                  activeFilterCount > 0 ? (
                    <Button size="small" onClick={clearFilters}>
                      清空筛选
                    </Button>
                  ) : undefined
                }
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            showTotal: (count) => `共 ${count} 条`,
            onChange: (next) => updateQuery({ page: next === 1 ? undefined : next }),
          }}
        />
      </SectionCard>

      <Modal
        open={editing !== null}
        title={editing === null ? '设置角色' : `设置角色 · ${editing.displayName}`}
        okText="保存"
        cancelText="取消"
        okButtonProps={{ icon: <SaveOutlined aria-hidden="true" /> }}
        cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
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
    </div>
  )
}
