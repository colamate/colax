/**
 * @name ManagersPanel.tsx
 * @description 管理员账号面板：列表、搜索筛选、分页、新建、启停、分配角色。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Plus, RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Input } from '@widget/ui/input'
import { Pagination } from '@widget/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { cx } from '@widget/lib/cx'
import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { ManagerItem } from '@widget/api/interface/managers'
import type { RoleItem } from '@widget/api/interface/roles'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import type { ManagerFormValues } from '@pages/permissions/interface/types'
import {
  EMPTY_MANAGER,
  toManagerDraft,
  validateManagerForm,
} from '@pages/permissions/lib/manager-form'
import { ManagerCreateDialog } from '@pages/permissions/components/ManagerCreateDialog'
import { ManagerRolesDialog } from '@pages/permissions/components/ManagerRolesDialog'
import styles from '@pages/permissions/components/ManagersPanel.module.css'

const PAGE_SIZE = 20

/**
 * 管理员账号面板：列表、搜索筛选、分页、新建、启停、分配角色。
 *
 * @param props.token 管理端 access token
 * @returns 管理员管理区域
 */
export function ManagersPanel(props: { token: string }): ReactElement {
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

  const openCreate = (): void => {
    setCreating(true)
    setForm(EMPTY_MANAGER)
    setError(null)
  }

  const create = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const validationError = validateManagerForm(form)
    if (validationError !== null) {
      setError(validationError)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.createManager(props.token, toManagerDraft(form))
      toast.success(`管理员 ${form.email.trim()} 已创建`)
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
    try {
      const next = manager.status === 'active' ? 'disabled' : 'active'
      await api.updateManagerStatus(props.token, manager.id, next)
      toast.success(`已${next === 'active' ? '启用' : '禁用'} ${manager.displayName}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const openRoles = (manager: ManagerItem): void => {
    setEditing(manager)
    setSelectedRoles(manager.roles)
  }

  const saveRoles = async (): Promise<void> => {
    if (editing === null) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.setManagerRoles(props.token, editing.id, selectedRoles)
      toast.success('角色已更新')
      setEditing(null)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search className={styles.searchIcon} />
          <Input
            id="managers-search"
            name="managers-search"
            className={styles.searchInput}
            placeholder="搜索邮箱或名称"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
        </div>
        <Select
          value={status}
          onValueChange={(value: 'active' | 'disabled' | 'all') =>
            updateQuery({ status: value, page: undefined })
          }
        >
          <SelectTrigger className={styles.statusSelect}>
            <SelectValue placeholder="全部状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="active">启用</SelectItem>
            <SelectItem value="disabled">禁用</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={openCreate}>
          <Plus />
          新建管理员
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
            <TableHead>邮箱</TableHead>
            <TableHead>名称</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>角色</TableHead>
            <TableHead>创建时间</TableHead>
            <TableHead align="right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {managers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className={styles.empty}>
                {busy ? '加载中…' : '没有匹配的管理员'}
              </TableCell>
            </TableRow>
          ) : (
            managers.map((manager) => (
              <TableRow key={manager.id}>
                <TableCell className={styles.email}>{manager.email}</TableCell>
                <TableCell>{manager.displayName}</TableCell>
                <TableCell>
                  <Badge variant={manager.status === 'active' ? 'success' : 'destructive'}>
                    {manager.status === 'active' ? '启用' : '禁用'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className={styles.roles}>
                    {manager.roles.map((role) => (
                      <Badge key={role} variant="secondary">
                        {role}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className={styles.time}>{formatDate(manager.createdAt)}</TableCell>
                <TableCell align="right">
                  <div className={styles.actions}>
                    <Button variant="ghost" size="sm" onClick={() => openRoles(manager)}>
                      角色
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cx(manager.status === 'active' && styles.danger)}
                      onClick={() => void toggleStatus(manager)}
                    >
                      {manager.status === 'active' ? '禁用' : '启用'}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        onPageChange={(next) => updateQuery({ page: next === 1 ? undefined : next })}
      />

      <ManagerCreateDialog
        open={creating}
        form={form}
        roles={roles}
        busy={busy}
        error={error}
        onFormChange={setForm}
        onSubmit={(event) => void create(event)}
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
