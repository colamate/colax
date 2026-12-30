/**
 * @name entry-ownership.test.ts
 * @description 自动化测试：入口唯一性归属清单与会话行菜单一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  actionsOwnedBy,
  ENTRY_OWNERSHIP,
  findOwnershipConflicts,
} from '@pages/sessions/lib/entry-ownership'
import { SESSION_ROW_ACTIONS } from '@pages/sessions/plugins/sidebar'

describe('入口唯一性', () => {
  it('每个业务动作只有一个归属界面，且不与移除列表冲突', () => {
    expect(findOwnershipConflicts()).toEqual([])
  })

  it('删除会话仅归属会话列表更多，应用设置与快捷键仅归属个人菜单', () => {
    expect(ENTRY_OWNERSHIP.find((item) => item.action === 'deleteSession')?.owner).toBe(
      'session-row-more',
    )
    expect(ENTRY_OWNERSHIP.find((item) => item.action === 'appSettings')?.owner).toBe(
      'personal-menu',
    )
    expect(ENTRY_OWNERSHIP.find((item) => item.action === 'shortcutsReference')?.owner).toBe(
      'personal-menu',
    )
    expect(actionsOwnedBy('session-header')).toEqual(['会话属性', '工作区文件', '会话配置'])
    expect(actionsOwnedBy('personal-menu')).toEqual(['应用设置', '快捷键', '退出登录'])
  })

  it('会话行更多菜单覆盖所有会话级管理动作', () => {
    const rowIDs = new Set(SESSION_ROW_ACTIONS.map((item) => item.id))
    const expected = [
      'rename',
      'pin',
      'unpin',
      'copy-id',
      'copy-link',
      'fork',
      'export',
      'archive',
      'unarchive',
      'delete',
    ]
    for (const id of expected) expect(rowIDs.has(id), `行菜单缺少 ${id}`).toBe(true)
    expect(rowIDs.has('settings')).toBe(false)
    expect(rowIDs.has('shortcuts')).toBe(false)
  })
})
