/**
 * @name RolesPanel.tsx
 * @description 角色与权限面板：列表、筛选、新建/编辑、删除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Plus, RefreshCw } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { cx } from '@widget/lib/cx'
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
  const [pendingDelete, setPendingDelete] = useState<RoleItem | null>(null)

  const refresh = (): void => setReloadKey((value) => value + 1)

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    Promise.all([
      api.listRoles(props.token, scope === 'all' ? undefined : scope),
      api.listPermissions(props.token),
    ])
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

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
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
        toast.success(`角色 ${draft.code} 已创建`)
      } else if (editing !== null) {
        await api.updateRole(props.token, editing.code, {
          name: draft.name,
          description: draft.description,
          permissionCodes: draft.permissionCodes,
        })
        toast.success('角色已更新')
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
      toast.success(`角色 ${role.code} 已删除`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
      setPendingDelete(null)
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <Select
          value={scope}
          onValueChange={(value: RoleItem['scope'] | 'all') =>
            updateQuery({ scope: value === 'all' ? undefined : value })
          }
        >
          <SelectTrigger className={styles.scopeSelect}>
            <SelectValue placeholder="全部范围" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部范围</SelectItem>
            <SelectItem value="user">注册用户</SelectItem>
            <SelectItem value="manager">管理端</SelectItem>
            <SelectItem value="both">通用</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={openCreate}>
          <Plus />
          新建角色
        </Button>
        <Button variant="outline" onClick={refresh} disabled={busy}>
          <RefreshCw className={cx(busy && styles.spinning)} />
          刷新
        </Button>
      </div>

      {error !== null && (
        <Alert variant="destructive" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>标识</TableHead>
            <TableHead>名称</TableHead>
            <TableHead>范围</TableHead>
            <TableHead>权限</TableHead>
            <TableHead>使用量</TableHead>
            <TableHead align="right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className={styles.empty}>
                {busy ? '加载中…' : '还没有角色'}
              </TableCell>
            </TableRow>
          ) : (
            roles.map((role) => (
              <TableRow key={role.code}>
                <TableCell>
                  <div className={styles.codeCell}>
                    <span className={styles.code}>{role.code}</span>
                    {role.builtIn && <Badge variant="outline">内置</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className={styles.name}>{role.name}</div>
                  {role.description !== null && (
                    <div className={styles.description}>{role.description}</div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="default">{scopeLabel(role.scope)}</Badge>
                </TableCell>
                <TableCell className={styles.count}>{role.permissions.length} 项</TableCell>
                <TableCell className={styles.usage}>
                  用户 {role.userCount} · 管理员 {role.managerCount}
                </TableCell>
                <TableCell align="right">
                  <div className={styles.actions}>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(role)}>
                      {role.builtIn ? '查看' : '编辑'}
                    </Button>
                    {!role.builtIn && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={styles.danger}
                        onClick={() => setPendingDelete(role)}
                      >
                        删除
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <RoleFormDialog
        open={creating || editing !== null}
        creating={creating}
        editing={editing}
        form={form}
        permissions={permissions}
        busy={busy}
        error={error}
        onFormChange={setForm}
        onSubmit={(event) => void save(event)}
        onClose={close}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`删除角色「${pendingDelete?.name ?? ''}」？`}
        description="此操作不可撤销。"
        confirmText="删除"
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (pendingDelete !== null) void remove(pendingDelete)
        }}
      />
    </div>
  )
}
