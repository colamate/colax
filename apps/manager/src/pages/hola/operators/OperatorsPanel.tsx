/**
 * @name OperatorsPanel.tsx
 * @description 运营商管理页：列表检索、新建、编辑、启停与删除。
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
import { Card, CardContent } from '@widget/ui/card'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Pagination } from '@widget/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { Textarea } from '@widget/ui/textarea'
import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { OperatorItem } from '@widget/api/interface/hola'
import { cx } from '@widget/lib/cx'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import {
  EMPTY_OPERATOR_FORM,
  toOperatorDraft,
  toOperatorForm,
  toOperatorPatch,
  validateOperatorForm,
  type OperatorFormValues,
} from '@pages/hola/operators/operator-form'
import styles from '@pages/hola/hola.module.css'

const PAGE_SIZE = 20

/** 运营商管理页：列表检索、新建、编辑、启停与删除。 */
export function OperatorsPanel(props: { token: string }): ReactElement {
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const query = params.get('query')?.trim() ?? ''
  const rawStatus = params.get('status')
  const status: 'all' | 'active' | 'disabled' =
    rawStatus === 'active' || rawStatus === 'disabled' ? rawStatus : 'all'
  const page = pageParam(params)
  const [operators, setOperators] = useState<OperatorItem[]>([])
  const [total, setTotal] = useState(0)
  const [input, setInput] = useState(query)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<OperatorItem | null>(null)
  const [form, setForm] = useState<OperatorFormValues>(EMPTY_OPERATOR_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<OperatorItem | null>(null)

  useEffect(() => {
    setInput(query)
  }, [query])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (input.trim() !== query) {
        updateQuery({ query: input.trim() === '' ? undefined : input.trim(), page: undefined })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [input, query])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    api
      .listOperators(props.token, {
        query: query === '' ? undefined : query,
        status: status === 'all' ? undefined : status,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((result) => {
        if (cancelled) return
        setOperators(result.items)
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
  }, [props.token, query, status, page, reloadKey])

  const refresh = (): void => setReloadKey((value) => value + 1)

  const openCreate = (): void => {
    setEditing(null)
    setForm(EMPTY_OPERATOR_FORM)
    setFormError(null)
    setDialogOpen(true)
  }

  const openEdit = (item: OperatorItem): void => {
    setEditing(item)
    setForm(toOperatorForm(item))
    setFormError(null)
    setDialogOpen(true)
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const validation = validateOperatorForm(form)
    if (validation !== null) {
      setFormError(validation)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      if (editing === null) {
        await api.createOperator(props.token, toOperatorDraft(form))
        toast.success('运营商已创建')
      } else {
        await api.updateOperator(props.token, editing.id, toOperatorPatch(form))
        toast.success('运营商已更新')
      }
      setDialogOpen(false)
      refresh()
    } catch (caught) {
      setFormError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (item: OperatorItem): Promise<void> => {
    const next = item.status === 'active' ? 'disabled' : 'active'
    try {
      await api.updateOperator(props.token, item.id, { status: next })
      toast.success(`已${next === 'active' ? '启用' : '停用'} ${item.name}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const remove = async (): Promise<void> => {
    if (deleting === null) return
    setBusy(true)
    try {
      await api.deleteOperator(props.token, deleting.id)
      toast.success('运营商已删除，关联用户已解除归属')
      setDeleting(null)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardContent className={styles.pageBody}>
        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <Input
              id="operator-search"
              className={styles.searchInput}
              placeholder="搜索名称、编码或联系人"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <Select
            value={status}
            onValueChange={(value: 'all' | 'active' | 'disabled') =>
              updateQuery({ status: value, page: undefined })
            }
          >
            <SelectTrigger className={styles.filterSelect}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="active">启用</SelectItem>
              <SelectItem value="disabled">停用</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={refresh} disabled={busy}>
            <RefreshCw className={cx(busy && styles.spinning)} />
            刷新
          </Button>
          <Button onClick={openCreate} data-testid="operator-create">
            <Plus />
            新建运营商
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
              <TableHead>名称</TableHead>
              <TableHead>编码</TableHead>
              <TableHead>联系人</TableHead>
              <TableHead align="right">关联用户</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>创建时间</TableHead>
              <TableHead align="right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {operators.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className={styles.empty}>
                  {busy ? '加载中…' : '暂无运营商，点击「新建运营商」创建'}
                </TableCell>
              </TableRow>
            ) : (
              operators.map((item) => (
                <TableRow key={item.id} data-testid="operator-row">
                  <TableCell>
                    <div>{item.name}</div>
                    {item.description !== null && (
                      <div className={styles.muted}>{item.description}</div>
                    )}
                  </TableCell>
                  <TableCell className={styles.mono}>{item.code}</TableCell>
                  <TableCell>
                    <div>{item.contactName ?? '—'}</div>
                    {item.contactEmail !== null && (
                      <div className={styles.mono}>{item.contactEmail}</div>
                    )}
                  </TableCell>
                  <TableCell align="right" numeric>
                    {item.userCount}
                  </TableCell>
                  <TableCell>
                    <Badge variant={item.status === 'active' ? 'success' : 'secondary'}>
                      {item.status === 'active' ? '启用' : '停用'}
                    </Badge>
                  </TableCell>
                  <TableCell className={styles.time}>{formatDate(item.createdAt)}</TableCell>
                  <TableCell align="right">
                    <div className={styles.actions}>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                        编辑
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void toggleStatus(item)}>
                        {item.status === 'active' ? '停用' : '启用'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={styles.danger}
                        onClick={() => setDeleting(item)}
                      >
                        删除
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={styles.dialogContent} data-testid="operator-dialog">
          <DialogHeader>
            <DialogTitle>{editing === null ? '新建运营商' : '编辑运营商'}</DialogTitle>
            <DialogDescription>运营商用于归属 Hola 用户并汇总运营看板。</DialogDescription>
          </DialogHeader>
          <form className={styles.form} onSubmit={(event) => void submit(event)}>
            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <Label htmlFor="operator-code">编码</Label>
                <Input
                  id="operator-code"
                  value={form.code}
                  placeholder="例如 east_china"
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              </div>
              <div className={styles.field}>
                <Label htmlFor="operator-name">名称</Label>
                <Input
                  id="operator-name"
                  value={form.name}
                  placeholder="例如 华东运营商"
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>
            </div>
            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <Label htmlFor="operator-contact-name">联系人</Label>
                <Input
                  id="operator-contact-name"
                  value={form.contactName}
                  onChange={(event) => setForm({ ...form, contactName: event.target.value })}
                />
              </div>
              <div className={styles.field}>
                <Label htmlFor="operator-contact-email">联系邮箱</Label>
                <Input
                  id="operator-contact-email"
                  value={form.contactEmail}
                  onChange={(event) => setForm({ ...form, contactEmail: event.target.value })}
                />
              </div>
              <div className={styles.field}>
                <Label htmlFor="operator-contact-phone">联系电话</Label>
                <Input
                  id="operator-contact-phone"
                  value={form.contactPhone}
                  onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
                />
              </div>
            </div>
            <div className={styles.field}>
              <Label htmlFor="operator-description">说明</Label>
              <Textarea
                id="operator-description"
                rows={3}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </div>
            <div className={styles.field}>
              <Label>状态</Label>
              <Select
                value={form.status}
                onValueChange={(value: 'active' | 'disabled') =>
                  setForm({ ...form, status: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">启用</SelectItem>
                  <SelectItem value="disabled">停用</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {formError !== null && <Alert variant="destructive">{formError}</Alert>}
            <DialogFooter className={styles.footer}>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving} data-testid="operator-save">
                {saving ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        title="删除这个运营商？"
        description="删除后，关联的 Hola 用户会保留但变为「未归属运营商」。"
        confirmText="删除"
        busy={busy}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        onConfirm={() => void remove()}
      />
    </Card>
  )
}
