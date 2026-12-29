/**
 * @name ManagersPanel.tsx
 * @description 管理员账号面板（Ant Design Table/Modal/Form/Select）：列表、筛选、分页、新建、启停、分配角色。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  CheckCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  StopOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { App as AntdApp, Button, Input, Popconfirm, Select, Space, Table, Tag } from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { ManagerItem } from '@widget/api/interface/managers'
import type { RoleItem } from '@widget/api/interface/roles'
import { describe } from '@widget/lib/describe-error'
import { useIsMobile, useMediaQuery } from '@widget/lib/use-media-query'
import { formatDate } from '@widget/lib/format-date'
import type { ManagerFormValues } from '@pages/permissions/interface/types'
import {
  EMPTY_MANAGER,
  toManagerDraft,
  validateManagerForm,
} from '@pages/permissions/lib/manager-form'
import { ManagerCreateDialog } from '@pages/permissions/components/ManagerCreateDialog'
import { ManagerRolesDialog } from '@pages/permissions/components/ManagerRolesDialog'
import {
  columnTitle,
  PageToolbar,
  RetryAlert,
  SectionCard,
  TableEmpty,
} from '@widget/module/page-frame/pageFrame'
import styles from '@pages/permissions/components/ManagersPanel.module.css'

const PAGE_SIZE = 20

/**
 * 管理员账号面板：列表、搜索筛选、分页、新建、启停、分配角色。
 *
 * @param props.token 管理端 access token
 * @returns 管理员管理区域
 */
export function ManagersPanel(props: { token: string }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const mobile = useIsMobile()
  const compact = useMediaQuery('(max-width: 1023px)')
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const search = params.get('query')?.trim() ?? ''
  const rawStatus = params.get('status')
  const status: 'active' | 'disabled' | 'all' =
    rawStatus === 'active' || rawStatus === 'disabled' ? rawStatus : 'all'
  const page = pageParam(params)
  const [managers, setManagers] = useState<ManagerItem[]>([])
  const [total, setTotal] = useState(0)
  const [input, setInput] = useState(search)
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<ManagerFormValues>(EMPTY_MANAGER)
  const [editing, setEditing] = useState<ManagerItem | null>(null)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const refresh = (): void => setReloadKey((value) => value + 1)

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
    Promise.all([
      api.listManagers(props.token, {
        query: search === '' ? undefined : search,
        status: status === 'all' ? undefined : status,
        page,
        pageSize: PAGE_SIZE,
      }),
      api.listRoles(props.token),
    ])
      .then(([result, roleList]) => {
        if (cancelled) return
        setManagers(result.items)
        setTotal(result.total)
        setRoles(roleList.filter((role) => role.scope !== 'user'))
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
  }, [props.token, search, status, page, reloadKey])

  const openCreate = (): void => {
    setCreating(true)
    setForm(EMPTY_MANAGER)
    setError(null)
  }

  const create = async (): Promise<void> => {
    const validationError = validateManagerForm(form)
    if (validationError !== null) {
      setError(validationError)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.createManager(props.token, toManagerDraft(form))
      messageApi.success(`管理员 ${form.email.trim()} 已创建`)
      setCreating(false)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async (manager: ManagerItem): Promise<void> => {
    setError(null)
    setPendingId(manager.id)
    try {
      const next = manager.status === 'active' ? 'disabled' : 'active'
      await api.updateManagerStatus(props.token, manager.id, next)
      messageApi.success(`已${next === 'active' ? '启用' : '禁用'} ${manager.displayName}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setPendingId(null)
    }
  }

  const openRoles = (manager: ManagerItem): void => {
    setEditing(manager)
    setSelectedRoles(manager.roles)
  }

  const saveRoles = async (): Promise<void> => {
    if (editing === null) return
    setBusy(true)
    setError(null)
    try {
      await api.setManagerRoles(props.token, editing.id, selectedRoles)
      messageApi.success('角色已更新')
      setEditing(null)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableProps<ManagerItem>['columns'] = [
    {
      title: columnTitle('邮箱'),
      dataIndex: 'email',
      key: 'email',
      width: 240,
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
    },
    {
      title: columnTitle('状态'),
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (value: ManagerItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'error'}>
          {value === 'active' ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      title: columnTitle('角色'),
      dataIndex: 'roles',
      key: 'roles',
      width: 140,
      render: (value: string[]) => (
        <Space size={4} wrap>
          {value.map((role) => (
            <Tag key={role}>{role}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: columnTitle('创建时间'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      render: (value: string) => <span className={styles.time}>{formatDate(value)}</span>,
    },
    {
      title: columnTitle('操作'),
      key: 'actions',
      width: mobile ? 96 : 140,
      fixed: 'right',
      align: 'right',
      render: (_, manager) => {
        const toggleLabel = manager.status === 'active' ? '禁用' : '启用'
        return (
          <Space size={mobile ? 2 : 0}>
            <Button
              type="link"
              size="small"
              icon={<SafetyCertificateOutlined aria-hidden="true" />}
              aria-label="角色"
              title="角色"
              onClick={() => openRoles(manager)}
            >
              {!mobile && '角色'}
            </Button>
            <Popconfirm
              title={`${toggleLabel}管理员「${manager.displayName}」？`}
              description={
                manager.status === 'active'
                  ? '禁用后该管理员将无法登录 Alpha Admin。'
                  : '启用后该管理员可重新登录管理端。'
              }
              okText={toggleLabel}
              cancelText="取消"
              okButtonProps={{ danger: manager.status === 'active' }}
              onConfirm={() => void toggleStatus(manager)}
            >
              <Button
                type="link"
                size="small"
                icon={
                  manager.status === 'active' ? (
                    <StopOutlined aria-hidden="true" />
                  ) : (
                    <CheckCircleOutlined aria-hidden="true" />
                  )
                }
                aria-label={toggleLabel}
                title={toggleLabel}
                danger={manager.status === 'active'}
                loading={pendingId === manager.id}
              >
                {!mobile && toggleLabel}
              </Button>
            </Popconfirm>
          </Space>
        )
      },
    },
  ]

  const activeFilterCount = (search === '' ? 0 : 1) + (status === 'all' ? 0 : 1)
  const clearFilters = (): void => {
    updateQuery({ query: undefined, status: undefined, page: undefined })
  }

  return (
    <div className={styles.page} data-table-page>
      <PageToolbar
        collapsible
        activeFilterCount={activeFilterCount}
        filters={
          <>
            <Input
              id="managers-search"
              name="managers-search"
              allowClear
              prefix={<SearchOutlined aria-hidden="true" />}
              className={styles.searchInput}
              aria-label="搜索管理员邮箱或名称"
              placeholder="搜索邮箱或名称"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <Select<'active' | 'disabled' | 'all'>
              value={status}
              aria-label="按管理员状态筛选"
              className={styles.statusSelect}
              onChange={(value) => updateQuery({ status: value, page: undefined })}
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'active', label: '启用' },
                { value: 'disabled', label: '禁用' },
              ]}
            />
          </>
        }
        actions={
          <>
            <Button icon={<ReloadOutlined aria-hidden="true" />} loading={busy} onClick={refresh}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined aria-hidden="true" />} onClick={openCreate}>
              新建管理员
            </Button>
          </>
        }
      />

      {error !== null && (
        <RetryAlert message={error} onRetry={refresh} onClose={() => setError(null)} />
      )}

      <SectionCard
        icon={<UserOutlined aria-hidden="true" />}
        title="管理员账号"
        meta={`共 ${total} 条`}
        fill
      >
        <Table<ManagerItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={
            compact
              ? columns.filter((col) => col.key === 'email' || col.key === 'actions')
              : columns
          }
          dataSource={managers}
          scroll={{ x: compact ? 340 : 880, y: 1 }}
          locale={{
            emptyText: busy ? (
              '加载中…'
            ) : (
              <TableEmpty
                title="没有匹配的管理员"
                hint={
                  activeFilterCount > 0 ? '尝试调整或清空筛选条件' : '点击右上角「新建管理员」创建'
                }
                action={
                  activeFilterCount > 0 ? (
                    <Button size="small" onClick={clearFilters}>
                      清空筛选
                    </Button>
                  ) : (
                    <Button size="small" onClick={openCreate}>
                      新建管理员
                    </Button>
                  )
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

      <ManagerCreateDialog
        open={creating}
        form={form}
        roles={roles}
        busy={busy}
        error={error}
        onFormChange={setForm}
        onSubmit={() => void create()}
        onClose={() => setCreating(false)}
      />

      <ManagerRolesDialog
        manager={editing}
        roles={roles}
        selected={selectedRoles}
        busy={busy}
        onChange={setSelectedRoles}
        onSave={() => void saveRoles()}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}
