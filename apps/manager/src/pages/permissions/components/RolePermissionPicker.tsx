/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Checkbox } from '@/widgets/ui/checkbox'
import type { PermissionItem } from '../../../widgets/api/interface/roles'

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
    <div className="grid max-h-60 gap-1.5 overflow-y-auto rounded-lg border border-border p-3 sm:grid-cols-2">
      {props.permissions.map((permission) => (
        <label key={permission.code} className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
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
