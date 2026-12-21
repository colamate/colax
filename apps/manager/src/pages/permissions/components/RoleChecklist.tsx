/**
 * @name RoleChecklist.tsx
 * @description 角色勾选清单，供新建管理员与设置角色两处复用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Checkbox } from '@widget/ui/checkbox'
import type { RoleItem } from '@widget/api/interface/roles'
import styles from '@pages/permissions/components/RoleChecklist.module.css'

/**
 * 角色勾选清单，供新建管理员与设置角色两处复用。
 *
 * @param props.roles 可选角色
 * @param props.selected 已选角色码
 * @param props.onChange 勾选变化后的新角色码列表
 * @param props.showPermissionCount 是否展示每个角色的权限数
 * @returns 角色勾选区域
 */
export function RoleChecklist(props: {
  roles: RoleItem[]
  selected: string[]
  onChange: (next: string[]) => void
  showPermissionCount: boolean
}): ReactElement {
  return (
    <div className={styles.list}>
      {props.roles.map((role) => (
        <label key={role.code} className={styles.row}>
          <Checkbox
            className={styles.checkbox}
            checked={props.selected.includes(role.code)}
            onCheckedChange={(value) =>
              props.onChange(
                value === true
                  ? [...props.selected, role.code]
                  : props.selected.filter((code) => code !== role.code),
              )
            }
          />
          <span>
            {role.name}（{role.code}
            {props.showPermissionCount ? ` · ${role.permissions.length} 项权限` : ''}）
          </span>
        </label>
      ))}
    </div>
  )
}
