/**
 * @name RolePermissionPicker.tsx
 * @description 权限勾选网格；内置角色只读时整体禁用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Checkbox } from '@widget/ui/checkbox'
import { cx } from '@widget/lib/cx'
import type { PermissionItem } from '@widget/api/interface/roles'
import styles from '@pages/permissions/components/RolePermissionPicker.module.css'

/**
 * 权限勾选网格；内置角色只读时整体禁用。
 *
 * @param props.permissions 权限目录
 * @param props.selected 已选权限码
 * @param props.disabled 是否只读
 * @param props.onChange 勾选变化后的新权限码列表
 * @returns 权限选择区域
 */
export function RolePermissionPicker(props: {
  permissions: PermissionItem[]
  selected: string[]
  disabled: boolean
  onChange: (next: string[]) => void
}): ReactElement {
  return (
    <div className={styles.grid}>
      {props.permissions.map((permission) => (
        <label
          key={permission.code}
          className={cx(styles.row, props.disabled && styles.rowDisabled)}
        >
          <Checkbox
            className={styles.checkbox}
            checked={props.selected.includes(permission.code)}
            disabled={props.disabled}
            onCheckedChange={(value) =>
              props.onChange(
                value === true
                  ? [...props.selected, permission.code]
                  : props.selected.filter((code) => code !== permission.code),
              )
            }
          />
          <span>
            {permission.name}（{permission.code}）
          </span>
        </label>
      ))}
    </div>
  )
}
