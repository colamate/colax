/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { RoleItem } from '../../../widgets/api/interface/roles'

/**
 * 角色范围的展示文案。
 *
 * @param scope 角色的作用域
 * @returns 中文标签
 */
export function scopeLabel(scope: RoleItem['scope']): string {
  return scope === 'user' ? '注册用户' : scope === 'manager' ? '管理端' : '通用'
}
