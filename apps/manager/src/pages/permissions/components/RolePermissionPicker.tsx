/**
 * @name RolePermissionPicker.tsx
 * @description 权限勾选网格（Ant Design Checkbox）；内置角色只读时整体禁用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Checkbox } from 'antd'
import type { ReactElement } from 'react'

import type { PermissionItem } from '@widget/api/interface/roles'
import styles from '@pages/permissions/components/RolePermissionPicker.module.css'

/**
 * 权限勾选网格（Ant Design Checkbox）；内置角色只读时整体禁用。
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
        <Checkbox
          key={permission.code}
          className={styles.row}
          checked={props.selected.includes(permission.code)}
          disabled={props.disabled}
          onChange={(event) =>
            props.onChange(
              event.target.checked
                ? [...props.selected, permission.code]
                : props.selected.filter((code) => code !== permission.code),
            )
          }
        >
          {permission.name}
          <span className={styles.permissionCode}>（{permission.code}）</span>
        </Checkbox>
      ))}
    </div>
  )
}
