/**
 * @name scope-label.ts
 * @description 角色范围的展示文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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
