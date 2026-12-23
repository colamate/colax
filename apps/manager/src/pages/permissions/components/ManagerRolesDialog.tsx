/**
 * @name ManagerRolesDialog.tsx
 * @description 设置管理员角色弹窗。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@widget/ui/dialog'
import type { ManagerItem } from '@widget/api/interface/managers'
import type { RoleItem } from '@widget/api/interface/roles'
import { RoleChecklist } from '@pages/permissions/components/RoleChecklist'
import styles from '@pages/permissions/components/ManagerRolesDialog.module.css'

/**
 * 设置管理员角色弹窗。
 *
 * @param props.manager 目标管理员；null 表示关闭
 * @param props.roles 可分配角色
 * @param props.selected 已选角色码
 * @param props.busy 提交中
 * @param props.onChange 勾选变化回调
 * @param props.onSave 保存回调
 * @param props.onClose 关闭回调
 * @returns 设置角色弹窗
 */
export function ManagerRolesDialog(props: {
  manager: ManagerItem | null
  roles: RoleItem[]
  selected: string[]
  busy: boolean
  onChange: (next: string[]) => void
  onSave: () => void
  onClose: () => void
}): ReactElement {
  return (
    <Dialog open={props.manager !== null} onOpenChange={(open) => (open ? null : props.onClose())}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>
            {props.manager === null ? '设置角色' : `设置角色 · ${props.manager.displayName}`}
          </DialogTitle>
        </DialogHeader>
        <RoleChecklist
          roles={props.roles}
          selected={props.selected}
          onChange={props.onChange}
          showPermissionCount={true}
        />
        <DialogFooter className={styles.footer}>
          <Button variant="outline" onClick={props.onClose}>
            取消
          </Button>
          <Button onClick={props.onSave} disabled={props.busy}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
