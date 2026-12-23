/**
 * @name UserDetailDialog.tsx
 * @description 用户详情弹窗：基础资料、会话概览、角色与运营商归属调整。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Label } from '@widget/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { api } from '@widget/api/api'
import type { OperatorItem } from '@widget/api/interface/hola'
import type { UserDetail } from '@widget/api/interface/users'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import styles from '@pages/users/users.module.css'

const UNASSIGNED = '__none'

/** 用户详情弹窗：基础资料、会话概览、角色与运营商归属调整。 */
export function UserDetailDialog(props: {
  token: string
  userId: string | null
  operators: readonly OperatorItem[]
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}): ReactElement {
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [operatorId, setOperatorId] = useState(UNASSIGNED)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.userId === null) {
      setDetail(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    api
      .getUser(props.token, props.userId)
      .then((result) => {
        if (cancelled) return
        setDetail(result)
        setOperatorId(result.operatorId ?? UNASSIGNED)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, props.userId])

  const saveOperator = async (): Promise<void> => {
    if (detail === null) return
    setSaving(true)
    setError(null)
    try {
      const updated = await api.setUserOperator(
        props.token,
        detail.id,
        operatorId === UNASSIGNED ? null : operatorId,
      )
      setDetail(updated)
      toast.success('运营商归属已更新')
      props.onSaved()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={props.userId !== null} onOpenChange={props.onOpenChange}>
      <DialogContent className={styles.dialogContent} data-testid="user-detail-dialog">
        <DialogHeader>
          <DialogTitle>用户详情</DialogTitle>
          <DialogDescription>查看 Hola 注册用户资料、会话概览与运营商归属。</DialogDescription>
        </DialogHeader>
        {error !== null && <Alert variant="destructive">{error}</Alert>}
        {loading && detail === null ? (
          <p className={styles.empty}>加载中…</p>
        ) : detail !== null ? (
          <>
            <div className={styles.detailGrid}>
              <Field label="显示名称" value={detail.displayName} />
              <Field label="邮箱" value={detail.email} />
              <Field label="用户 ID" value={detail.id} mono />
              <Field label="状态">
                <Badge variant={detail.status === 'active' ? 'success' : 'destructive'}>
                  {detail.status === 'active' ? '正常' : '黑名单'}
                </Badge>
              </Field>
              <Field
                label="角色"
                value={detail.roles.length === 0 ? '无' : detail.roles.join('、')}
              />
              <Field label="会话数" value={String(detail.sessionCount)} />
              <Field label="注册时间" value={formatDate(detail.createdAt)} />
              <Field
                label="最近登录"
                value={detail.lastLoginAt === null ? '—' : formatDate(detail.lastLoginAt)}
              />
              <Field
                label="最近会话"
                value={detail.lastSessionAt === null ? '—' : formatDate(detail.lastSessionAt)}
              />
            </div>
            <div className={styles.operatorField}>
              <Label>所属运营商</Label>
              <div className={styles.operatorRow}>
                <Select value={operatorId} onValueChange={(value) => setOperatorId(String(value))}>
                  <SelectTrigger data-testid="user-operator-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNASSIGNED}>未归属运营商</SelectItem>
                    {props.operators.map((operator) => (
                      <SelectItem key={operator.id} value={operator.id}>
                        {operator.name} · {operator.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  onClick={() => void saveOperator()}
                  disabled={saving}
                  data-testid="user-operator-save"
                >
                  {saving ? '保存中…' : '保存归属'}
                </Button>
              </div>
            </div>
          </>
        ) : null}
        <DialogFooter className={styles.footer}>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field(props: {
  label: string
  value?: string
  mono?: boolean
  children?: ReactElement
}): ReactElement {
  return (
    <div className={styles.detailItem}>
      <span className={styles.detailLabel}>{props.label}</span>
      {props.children ?? (
        <span className={`${styles.detailValue} ${props.mono === true ? styles.mono : ''}`}>
          {props.value}
        </span>
      )}
    </div>
  )
}
