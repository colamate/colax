/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Plus, RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@/widgets/ui/alert'
import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Input } from '@/widgets/ui/input'
import { Pagination } from '@/widgets/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/widgets/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/widgets/ui/table'
import { cn } from '@/widgets/lib/cn'
import { api } from '../../../widgets/api/api'
import type { ManagerItem } from '../../../widgets/api/interface/managers'
import type { RoleItem } from '../../../widgets/api/interface/roles'
import { describe } from '../../../widgets/lib/describe-error'
import { formatDate } from '../../../widgets/lib/format-date'
import type { ManagerFormValues } from '../interface/types'
import { EMPTY_MANAGER, toManagerDraft, validateManagerForm } from '../lib/manager-form'
import { ManagerCreateDialog } from './ManagerCreateDialog'
import { ManagerRolesDialog } from './ManagerRolesDialog'

const PAGE_SIZE = 20

/**
 * 管理员账号面板：列表、搜索筛选、分页、新建、启停、分配角色。
 *
 * @param props.token 管理端 access token
 * @returns 管理员管理区域
 */
export function ManagersPanel(props: { token: string }): ReactElement {
  const [managers, setManagers] = useState<ManagerItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'active' | 'disabled' | 'all'>('all')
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
    const timer = setTimeout(() => setSearch(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="managers-search"
            name="managers-search"
            className="pl-8"
            placeholder="搜索邮箱或名称"
            value={input}
            onChange={(event) => {
              setInput(event.target.value)
              setPage(1)
            }}
          />
        </div>
        <Select
          value={status}
          onValueChange={(value: 'active' | 'disabled' | 'all') => {
            setStatus(value)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-36">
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
          <RefreshCw className={cn(busy && 'animate-spin')} />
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
            <TableHead className="text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {managers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                {busy ? '加载中…' : '没有匹配的管理员'}
              </TableCell>
            </TableRow>
          ) : (
            managers.map((manager) => (
              <TableRow key={manager.id}>
                <TableCell className="font-mono text-xs">{manager.email}</TableCell>
                <TableCell>{manager.displayName}</TableCell>
                <TableCell>
                  <Badge variant={manager.status === 'active' ? 'success' : 'destructive'}>
                    {manager.status === 'active' ? '启用' : '禁用'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {manager.roles.map((role) => (
                      <Badge key={role} variant="secondary">
                        {role}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  {formatDate(manager.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openRoles(manager)}>
                      角色
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn(
                        manager.status === 'active' && 'text-destructive hover:text-destructive',
                      )}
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

      <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />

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
