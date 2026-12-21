/**
 * @name users.tsx
 * @description 注册用户管理：检索、启停与角色分配。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@/widgets/ui/alert'
import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { Checkbox } from '@/widgets/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/widgets/ui/dialog'
import { Input } from '@/widgets/ui/input'
import { Pagination } from '@/widgets/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/widgets/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/widgets/ui/table'
import { cx } from '@/widgets/lib/cx'
import { api } from '../../widgets/api/api'
import type { RoleItem } from '../../widgets/api/interface/roles'
import type { UserItem } from '../../widgets/api/interface/users'
import { describe } from '../../widgets/lib/describe-error'
import { formatDate } from '../../widgets/lib/format-date'
import styles from './users.module.css'

const PAGE_SIZE = 20

/** 注册用户管理：检索、启停与角色分配。 */
export function Users(props: { token: string }): ReactElement {
  const [users, setUsers] = useState<UserItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'active' | 'disabled' | 'all'>('all')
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
        status: status === 'all' ? undefined : status,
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

  const refresh = (): void => setReloadKey((value) => value + 1)

  const toggleStatus = async (user: UserItem): Promise<void> => {
    setError(null)
    try {
      const next = user.status === 'active' ? 'disabled' : 'active'
      await api.updateUserStatus(props.token, user.id, next)
      toast.success(`已${next === 'active' ? '启用' : '禁用'} ${user.displayName}`)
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
    if (editing === null) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.setUserRoles(props.token, editing.id, selectedRoles)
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
    <Card>
      <CardContent className={styles.body}>
        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <Input
              id="users-search"
              name="users-search"
              className={styles.searchInput}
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
            <SelectTrigger className={styles.statusSelect}>
              <SelectValue placeholder="全部状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="active">启用</SelectItem>
              <SelectItem value="disabled">禁用</SelectItem>
            </SelectContent>
          </Select>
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
              <TableHead>注册时间</TableHead>
              <TableHead>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className={styles.empty}>
                  {busy ? '加载中…' : '没有匹配的用户'}
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className={styles.email}>{user.email}</TableCell>
                  <TableCell>{user.displayName}</TableCell>
                  <TableCell>
                    <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>
                      {user.status === 'active' ? '启用' : '禁用'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {user.roles.length === 0 ? (
                      <span className={styles.muted}>无</span>
                    ) : (
                      <div className={styles.roles}>
                        {user.roles.map((role) => (
                          <Badge key={role} variant="secondary">
                            {role}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className={styles.time}>{formatDate(user.createdAt)}</TableCell>
                  <TableCell>
                    <div className={styles.actions}>
                      <Button variant="ghost" size="sm" onClick={() => openRoles(user)}>
                        角色
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cx(user.status === 'active' && styles.danger)}
                        onClick={() => void toggleStatus(user)}
                      >
                        {user.status === 'active' ? '禁用' : '启用'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </CardContent>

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
            <DialogDescription>角色权限由「权限管理 → 角色与权限」定义。</DialogDescription>
          </DialogHeader>
          <div className={styles.roleList}>
            {roles.length === 0 ? (
              <span className={styles.muted}>暂无可分配角色</span>
            ) : (
              roles.map((role) => (
                <label key={role.code} className={styles.roleRow}>
                  <Checkbox
                    className={styles.roleCheckbox}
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
              ))
            )}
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
    </Card>
  )
}
