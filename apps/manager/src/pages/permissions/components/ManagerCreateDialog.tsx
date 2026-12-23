/**
 * @name ManagerCreateDialog.tsx
 * @description 新建管理员弹窗。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FormEvent, ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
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
import { PasswordInput } from '@widget/ui/password-input'
import type { RoleItem } from '@widget/api/interface/roles'
import type { ManagerFormValues } from '@pages/permissions/interface/types'
import { RoleChecklist } from '@pages/permissions/components/RoleChecklist'
import styles from '@pages/permissions/components/ManagerCreateDialog.module.css'

/**
 * 新建管理员弹窗。
 *
 * @param props.open 是否显示
 * @param props.form 受控表单值
 * @param props.roles 可分配角色
 * @param props.busy 提交中
 * @param props.error 当前错误文案
 * @param props.onFormChange 表单变化回调
 * @param props.onSubmit 表单提交回调
 * @param props.onClose 关闭回调
 * @returns 新建管理员弹窗
 */
export function ManagerCreateDialog(props: {
  open: boolean
  form: ManagerFormValues
  roles: RoleItem[]
  busy: boolean
  error: string | null
  onFormChange: (next: ManagerFormValues) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}): ReactElement {
  const { form, onFormChange } = props

  return (
    <Dialog open={props.open} onOpenChange={(open) => (open ? null : props.onClose())}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>新建管理员</DialogTitle>
          <DialogDescription>管理端账号与 Hola 产品账号不互通。</DialogDescription>
        </DialogHeader>
        <form className={styles.form} onSubmit={props.onSubmit}>
          <div className={styles.field}>
            <Label htmlFor="manager-new-email">邮箱</Label>
            <Input
              id="manager-new-email"
              value={form.email}
              onChange={(event) => onFormChange({ ...form, email: event.target.value })}
              autoComplete="off"
            />
          </div>
          <div className={styles.field}>
            <Label htmlFor="manager-new-name">名称</Label>
            <Input
              id="manager-new-name"
              value={form.displayName}
              onChange={(event) => onFormChange({ ...form, displayName: event.target.value })}
              autoComplete="off"
            />
          </div>
          <div className={styles.field}>
            <Label htmlFor="manager-new-password">初始密码（至少 8 位）</Label>
            <PasswordInput
              id="manager-new-password"
              value={form.password}
              onChange={(event) => onFormChange({ ...form, password: event.target.value })}
              autoComplete="new-password"
            />
          </div>
          <div className={styles.field}>
            <Label>角色</Label>
            <RoleChecklist
              roles={props.roles}
              selected={form.roleCodes}
              onChange={(roleCodes) => onFormChange({ ...form, roleCodes })}
              showPermissionCount={true}
            />
          </div>
          {props.error !== null && <Alert variant="destructive">{props.error}</Alert>}
          <DialogFooter className={styles.footer}>
            <Button type="button" variant="outline" onClick={props.onClose}>
              取消
            </Button>
            <Button type="submit" disabled={props.busy}>
              创建
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
