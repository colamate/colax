/**
 * @name RolesPanel.tsx
 * @description 角色与权限面板（Ant Design Table/Modal/Popconfirm）：列表、筛选、新建/编辑、删除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, App as AntdApp, Button, Flex, Popconfirm, Select, Space, Table, Tag } from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { PermissionItem, RoleDraft, RoleItem } from '@widget/api/interface/roles'
import { describe } from '@widget/lib/describe-error'
import type { RoleFormValues } from '@pages/permissions/interface/types'
import { EMPTY_ROLE, toRoleDraft, validateRoleForm } from '@pages/permissions/lib/role-form'
import { scopeLabel } from '@pages/permissions/lib/scope-label'
import { RoleFormDialog } from '@pages/permissions/components/RoleFormDialog'
import styles from '@pages/permissions/components/RolesPanel.module.css'

/**
 * 角色与权限面板：列表、筛选、新建/编辑、删除。
 *
 * @param props.token 管理端 access token
 * @returns 角色管理区域
 */
export function RolesPanel(props: { token: string }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const rawScope = params.get('scope')
  const scope: RoleItem['scope'] | 'all' =
    rawScope === 'user' || rawScope === 'manager' || rawScope === 'both' ? rawScope : 'all'
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [permissions, setPermissions] = useState<PermissionItem[]>([])
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<RoleItem | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<RoleFormValues>(EMPTY_ROLE)
  const [error, setError] = useState<string | null>(null)

  const refresh = (): void => setReloadKey((value) => value + 1)

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    Promise.all([
      api.listRoles(props.token, scope === 'all' ? undefined : scope),
      api.listPermissions(props.token),
    ])
      .then(([roleList, permissionList]) => {
        if (cancelled) return
        setRoles(roleList)
        setPermissions(permissionList)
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
  }, [props.token, scope, reloadKey])

  const openCreate = (): void => {
    setCreating(true)
    setEditing(null)
    setForm(EMPTY_ROLE)
    setError(null)
  }

  const openEdit = (role: RoleItem): void => {
    setCreating(false)
    setEditing(role)
    setForm({
      code: role.code,
      name: role.name,
      description: role.description ?? '',
      scope: role.scope,
      permissionCodes: role.permissions,
    })
    setError(null)
  }

  const close = (): void => {
    setCreating(false)
    setEditing(null)
    setForm(EMPTY_ROLE)
  }

  const save = async (): Promise<void> => {
    const validationError = validateRoleForm(form)
    if (validationError !== null) {
      setError(validationError)
      return
    }
    const draft: RoleDraft = toRoleDraft(form)
    setBusy(true)
    setError(null)
    try {
      if (creating) {
        await api.createRole(props.token, draft)
        messageApi.success(`角色 ${draft.code} 已创建`)
      } else if (editing !== null) {
        await api.updateRole(props.token, editing.code, {
          name: draft.name,
          description: draft.description,
          permissionCodes: draft.permissionCodes,
        })
        messageApi.success('角色已更新')
      }
      close()
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (role: RoleItem): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await api.deleteRole(props.token, role.code)
      messageApi.success(`角色 ${role.code} 已删除`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableProps<RoleItem>['columns'] = [
    {
      title: '标识',
      dataIndex: 'code',
      key: 'code',
      render: (value: string, role) => (
        <Space size={8}>
          <span className={styles.code}>{value}</span>
          {role.builtIn && <Tag>内置</Tag>}
        </Space>
      ),
    },
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (value: string, role) => (
        <div>
          <div className={styles.name}>{value}</div>
          {role.description !== null && (
            <div className={styles.description}>{role.description}</div>
          )}
        </div>
      ),
    },
    {
      title: '范围',
      dataIndex: 'scope',
      key: 'scope',
      render: (value: RoleItem['scope']) => <Tag color="blue">{scopeLabel(value)}</Tag>,
    },
    {
      title: '权限',
      dataIndex: 'permissions',
      key: 'permissions',
      render: (value: string[]) => `${value.length} 项`,
    },
    {
      title: '使用量',
      key: 'usage',
      render: (_, role) => (
        <span className={styles.usage}>
          用户 {role.userCount} · 管理员 {role.managerCount}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      align: 'right',
      render: (_, role) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(role)}>
            {role.builtIn ? '查看' : '编辑'}
          </Button>
          {!role.builtIn && (
            <Popconfirm
              title={`删除角色「${role.name}」？`}
              description="此操作不可撤销。"
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => void remove(role)}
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
    <Flex vertical gap={16}>
      <Flex wrap gap={8} align="center">
        <Select<RoleItem['scope'] | 'all'>
          value={scope}
          className={styles.scopeSelect}
          onChange={(value) => updateQuery({ scope: value === 'all' ? undefined : value })}
          options={[
            { value: 'all', label: '全部范围' },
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
      </Flex>

      {error !== null && (
        <Alert type="error" showIcon title={error} closable={{ onClose: () => setError(null) }} />
      )}

      <Table<RoleItem>
        rowKey="code"
        size="medium"
        loading={busy}
        columns={columns}
        dataSource={roles}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: busy ? '加载中…' : '还没有角色' }}
        pagination={false}
      />

      <RoleFormDialog
        open={creating || editing !== null}
        creating={creating}
        editing={editing}
        form={form}
        permissions={permissions}
        busy={busy}
        error={error}
        onFormChange={setForm}
        onSubmit={() => void save()}
        onClose={close}
      />
    </Flex>
  )
}
