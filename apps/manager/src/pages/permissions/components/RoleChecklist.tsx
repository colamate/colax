/**
 * @name RoleChecklist.tsx
 * @description 角色勾选清单（Ant Design Checkbox），供新建管理员与设置角色复用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Checkbox } from 'antd'
import type { ReactElement } from 'react'

import type { RoleItem } from '@widget/api/interface/roles'
import styles from '@pages/permissions/components/RoleChecklist.module.css'

/**
 * 角色勾选清单（Ant Design Checkbox），供新建管理员与设置角色复用。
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
        <Checkbox
          key={role.code}
          className={styles.row}
          checked={props.selected.includes(role.code)}
          onChange={(event) =>
            props.onChange(
              event.target.checked
                ? [...props.selected, role.code]
                : props.selected.filter((code) => code !== role.code),
            )
          }
        >
          {role.name}（{role.code}
          {props.showPermissionCount ? ` · ${role.permissions.length} 项权限` : ''}）
        </Checkbox>
      ))}
    </div>
  )
}
