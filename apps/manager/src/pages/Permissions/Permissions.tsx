/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Plus, RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Pagination } from '@/components/ui/pagination'
import { PasswordInput } from '@/components/ui/password-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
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

/** 权限管理：角色与管理员账号。 */
export function Permissions(props: { token: string }): ReactElement {
  return (
    <Card>
      <CardContent className="p-5">
        <Tabs defaultValue="roles">
          <TabsList>
            <TabsTrigger value="roles">角色与权限</TabsTrigger>
            <TabsTrigger value="managers">管理员账号</TabsTrigger>
          </TabsList>
          <TabsContent value="roles">
            <RolesPanel token={props.token} />
          </TabsContent>
          <TabsContent value="managers">
            <ManagersPanel token={props.token} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}

interface RoleFormValues {
  code: string
  name: string
  description: string
  scope: RoleItem['scope']
  permissionCodes: string[]
}

const EMPTY_ROLE: RoleFormValues = {
  code: '',
  name: '',
  description: '',
  scope: 'both',
  permissionCodes: [],
}

function RolesPanel(props: { token: string }): ReactElement {
  const [roles, setRoles] = useState<RoleItem[]>([])
  const [permissions, setPermissions] = useState<PermissionItem[]>([])
  const [scope, setScope] = useState<RoleItem['scope'] | 'all'>('all')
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
    if (!/^[a-z][a-z0-9_]*$/.test(form.code)) {
      setError('标识必须以小写字母开头，只包含小写字母、数字和下划线')
      return
    }
    if (form.name.trim() === '') {
      setError('请输入名称')
      return
    }
    const draft: RoleDraft = {
      code: form.code,
      name: form.name.trim(),
      description: form.description.trim(),
      scope: form.scope,
      permissionCodes: form.permissionCodes,
    }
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={scope} onValueChange={(value: RoleItem['scope'] | 'all') => setScope(value)}>
          <SelectTrigger className="w-40">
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
            <TableHead>标识</TableHead>
            <TableHead>名称</TableHead>
            <TableHead>范围</TableHead>
            <TableHead>权限</TableHead>
            <TableHead>使用量</TableHead>
            <TableHead className="text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                {busy ? '加载中…' : '还没有角色'}
              </TableCell>
            </TableRow>
          ) : (
            roles.map((role) => (
              <TableRow key={role.code}>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs">{role.code}</span>
                    {role.builtIn && <Badge variant="outline">内置</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-sm">{role.name}</div>
                  {role.description !== null && (
                    <div className="text-xs text-muted-foreground">{role.description}</div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="default">{scopeLabel(role.scope)}</Badge>
                </TableCell>
                <TableCell className="text-sm">{role.permissions.length} 项</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  用户 {role.userCount} · 管理员 {role.managerCount}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(role)}>
                      {role.builtIn ? '查看' : '编辑'}
                    </Button>
                    {!role.builtIn && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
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

      <Dialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{creating ? '新建角色' : `编辑角色 · ${editing?.code ?? ''}`}</DialogTitle>
            <DialogDescription>内置角色只读；自定义角色可修改名称与权限。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void save(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="role-code">标识</Label>
                <Input
                  id="role-code"
                  value={form.code}
                  disabled={!creating}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="例如 content_editor"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="role-name">名称</Label>
                <Input
                  id="role-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-description">说明</Label>
              <Input
                id="role-description"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label>范围</Label>
              <Select
                value={form.scope}
                onValueChange={(value: RoleItem['scope']) => setForm({ ...form, scope: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">注册用户</SelectItem>
                  <SelectItem value="manager">管理端</SelectItem>
                  <SelectItem value="both">通用</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>权限</Label>
              <div className="grid max-h-60 gap-1.5 overflow-y-auto rounded-lg border border-border p-3 sm:grid-cols-2">
                {permissions.map((permission) => (
                  <label key={permission.code} className="flex items-start gap-2 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={form.permissionCodes.includes(permission.code)}
                      disabled={editing?.builtIn === true}
                      onCheckedChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          permissionCodes:
                            value === true
                              ? [...current.permissionCodes, permission.code]
                              : current.permissionCodes.filter((code) => code !== permission.code),
                        }))
                      }
                    />
                    <span>
                      {permission.name}（{permission.code}）
                    </span>
                  </label>
                ))}
              </div>
            </div>
            {error !== null && <Alert variant="destructive">{error}</Alert>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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

interface ManagerFormValues {
  email: string
  displayName: string
  password: string
  roleCodes: string[]
}

const EMPTY_MANAGER: ManagerFormValues = {
  email: '',
  displayName: '',
  password: '',
  roleCodes: [],
}

function ManagersPanel(props: { token: string }): ReactElement {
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('请输入有效邮箱')
      return
    }
    if (form.displayName.trim() === '') {
      setError('请输入名称')
      return
    }
    if (form.password.length < 8) {
      setError('初始密码至少 8 位')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.createManager(props.token, {
        email: form.email.trim(),
        displayName: form.displayName.trim(),
        password: form.password,
        roleCodes: form.roleCodes,
      })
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

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建管理员</DialogTitle>
            <DialogDescription>管理端账号与 Hola 产品账号不互通。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void create(event)}>
            <div className="space-y-1.5">
              <Label htmlFor="manager-new-email">邮箱</Label>
              <Input
                id="manager-new-email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manager-new-name">名称</Label>
              <Input
                id="manager-new-name"
                value={form.displayName}
                onChange={(event) => setForm({ ...form, displayName: event.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manager-new-password">初始密码（至少 8 位）</Label>
              <PasswordInput
                id="manager-new-password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label>角色</Label>
              <div className="grid max-h-48 gap-1.5 overflow-y-auto rounded-lg border border-border p-3">
                {roles.map((role) => (
                  <label key={role.code} className="flex items-start gap-2 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={form.roleCodes.includes(role.code)}
                      onCheckedChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          roleCodes:
                            value === true
                              ? [...current.roleCodes, role.code]
                              : current.roleCodes.filter((code) => code !== role.code),
                        }))
                      }
                    />
                    <span>
                      {role.name}（{role.code} · {role.permissions.length} 项权限）
                    </span>
                  </label>
                ))}
              </div>
            </div>
            {error !== null && <Alert variant="destructive">{error}</Alert>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                创建
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing === null ? '设置角色' : `设置角色 · ${editing.displayName}`}
            </DialogTitle>
          </DialogHeader>
          <div className="grid max-h-72 gap-2 overflow-y-auto rounded-lg border border-border p-3">
            {roles.map((role) => (
              <label key={role.code} className="flex items-start gap-2 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={selectedRoles.includes(role.code)}
                  onCheckedChange={(value) =>
                    setSelectedRoles((current) =>
                      value === true
                        ? [...current, role.code]
                        : current.filter((code) => code !== role.code),
                    )
                  }
                />
                <span>
                  {role.name}（{role.code} · {role.permissions.length} 项权限）
                </span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button onClick={() => void saveRoles()} disabled={busy}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
