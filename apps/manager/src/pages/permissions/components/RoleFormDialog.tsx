/**
 * @name RoleFormDialog.tsx
 * @description 角色新建/编辑弹窗。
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import type { PermissionItem, RoleItem } from '@widget/api/interface/roles'
import type { RoleFormValues } from '@pages/permissions/interface/types'
import { RolePermissionPicker } from '@pages/permissions/components/RolePermissionPicker'
import styles from '@pages/permissions/components/RoleFormDialog.module.css'

/**
 * 角色新建/编辑弹窗。
 *
 * @param props.open 是否显示
 * @param props.creating true 表示新建，false 表示编辑
 * @param props.editing 编辑中的角色；新建时为 null
 * @param props.form 受控表单值
 * @param props.permissions 权限目录
 * @param props.busy 提交中
 * @param props.error 当前错误文案
 * @param props.onFormChange 表单变化回调
 * @param props.onSubmit 表单提交回调
 * @param props.onClose 关闭回调
 * @returns 角色表单弹窗
 */
export function RoleFormDialog(props: {
  open: boolean
  creating: boolean
  editing: RoleItem | null
  form: RoleFormValues
  permissions: PermissionItem[]
  busy: boolean
  error: string | null
  onFormChange: (next: RoleFormValues) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}): ReactElement {
  const { form, onFormChange } = props
  const readOnly = props.editing?.builtIn === true

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>
            {props.creating ? '新建角色' : `编辑角色 · ${props.editing?.code ?? ''}`}
          </DialogTitle>
          <DialogDescription>内置角色只读；自定义角色可修改名称与权限。</DialogDescription>
        </DialogHeader>
        <form className={styles.form} onSubmit={props.onSubmit}>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <Label htmlFor="role-code">标识</Label>
              <Input
                id="role-code"
                value={form.code}
                disabled={!props.creating}
                onChange={(event) => onFormChange({ ...form, code: event.target.value })}
                placeholder="例如 content_editor"
                autoComplete="off"
              />
            </div>
            <div className={styles.field}>
              <Label htmlFor="role-name">名称</Label>
              <Input
                id="role-name"
                value={form.name}
                disabled={readOnly}
                onChange={(event) => onFormChange({ ...form, name: event.target.value })}
                autoComplete="off"
              />
            </div>
          </div>
          <div className={styles.field}>
            <Label htmlFor="role-description">说明</Label>
            <Input
              id="role-description"
              value={form.description}
              disabled={readOnly}
              onChange={(event) => onFormChange({ ...form, description: event.target.value })}
              autoComplete="off"
            />
          </div>
          <div className={styles.field}>
            <Label>范围</Label>
            <Select
              value={form.scope}
              onValueChange={(value: RoleItem['scope']) => onFormChange({ ...form, scope: value })}
            >
              <SelectTrigger disabled={readOnly}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">注册用户</SelectItem>
                <SelectItem value="manager">管理端</SelectItem>
                <SelectItem value="both">通用</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className={styles.field}>
            <Label>权限</Label>
            <RolePermissionPicker
              permissions={props.permissions}
              selected={form.permissionCodes}
              disabled={readOnly}
              onChange={(permissionCodes) => onFormChange({ ...form, permissionCodes })}
            />
          </div>
          {props.error !== null && <Alert variant="destructive">{props.error}</Alert>}
          <DialogFooter className={styles.footer}>
            <Button type="button" variant="outline" onClick={props.onClose}>
              取消
            </Button>
            <Button type="submit" disabled={props.busy || readOnly}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
