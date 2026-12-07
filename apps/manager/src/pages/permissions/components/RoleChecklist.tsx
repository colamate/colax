/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Checkbox } from '@/widgets/ui/checkbox'
import type { RoleItem } from '../../../widgets/api/interface/roles'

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
    <div className="grid max-h-72 gap-1.5 overflow-y-auto rounded-lg border border-border p-3">
      {props.roles.map((role) => (
        <label key={role.code} className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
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
