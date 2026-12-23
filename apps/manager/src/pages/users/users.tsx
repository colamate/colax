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

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Checkbox } from '@widget/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Input } from '@widget/ui/input'
import { Pagination } from '@widget/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { cx } from '@widget/lib/cx'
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

/** 注册用户管理：检索、启停与角色分配。 */
export function Users(props: { token: string }): ReactElement {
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
      toast.success(`已${next === 'active' ? '移出黑名单' : '加入黑名单'} ${user.displayName}`)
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
              <SelectItem value="active">正常</SelectItem>
              <SelectItem value="disabled">黑名单</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={operatorFilter}
            onValueChange={(value) =>
              updateQuery({
                operatorId: value === '__all' ? undefined : String(value),
                page: undefined,
              })
            }
          >
            <SelectTrigger className={styles.statusSelect}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">全部运营商</SelectItem>
              {operators.map((operator) => (
                <SelectItem key={operator.id} value={operator.id}>
                  {operator.name}
                </SelectItem>
              ))}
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
              <TableHead>运营商</TableHead>
              <TableHead>角色</TableHead>
              <TableHead>注册时间</TableHead>
              <TableHead align="right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className={styles.empty}>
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
                      {user.status === 'active' ? '正常' : '黑名单'}
                    </Badge>
                  </TableCell>
                  <TableCell>{user.operatorName ?? '未归属'}</TableCell>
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
                  <TableCell align="right">
                    <div className={styles.actions}>
                      <Button variant="ghost" size="sm" onClick={() => setDetailId(user.id)}>
                        详情
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openRoles(user)}>
                        角色
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cx(user.status === 'active' && styles.danger)}
                        onClick={() => void toggleStatus(user)}
                      >
                        {user.status === 'active' ? '加入黑名单' : '移出黑名单'}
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
      </CardContent>

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent className={styles.dialogContent}>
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
          <DialogFooter className={styles.footer}>
            <Button variant="outline" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button onClick={() => void saveRoles()} disabled={busy}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
