/**
 * @name sidebar-registry.test.ts
 * @description 自动化测试：assetPanelEntries
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it, vi } from 'vitest'

import { assetPanelEntries, sessionRowActions } from '@pages/sessions/lib/sidebar-registry'
import { SESSION_ROW_ACTIONS, SIDEBAR_PANELS } from '@pages/sessions/plugins/sidebar'

function handlers() {
  return {
    onRename: vi.fn(),
    onPin: vi.fn(),
    onUnpin: vi.fn(),
    onCopyId: vi.fn(),
    onCopyLink: vi.fn(),
    onFork: vi.fn(),
    onExport: vi.fn(),
    onArchive: vi.fn(),
    onUnarchive: vi.fn(),
    onDelete: vi.fn(),
  }
}

describe('assetPanelEntries', () => {
  it('按贡献点顺序返回入口并接好打开回调', () => {
    const onOpenAssets = vi.fn()
    const onOpenAiProducts = vi.fn()
    const entries = assetPanelEntries({ onOpenAssets, onOpenAiProducts }, SIDEBAR_PANELS)
    expect(entries.map((item) => item.id)).toEqual(['extensions', 'ai-products'])
    entries[0]?.onOpen()
    entries[1]?.onOpen()
    expect(onOpenAssets).toHaveBeenCalledTimes(1)
    expect(onOpenAiProducts).toHaveBeenCalledTimes(1)
  })
})

describe('sessionRowActions', () => {
  it('未归档行给出重命名/置顶/复制/归档/删除，复制前有分隔线', () => {
    const actions = sessionRowActions({ archived: false }, handlers(), SESSION_ROW_ACTIONS)
    expect(actions.map((item) => item.id)).toEqual([
      'rename',
      'pin',
      'copy-id',
      'copy-link',
      'fork',
      'export',
      'archive',
      'delete',
    ])
    expect(actions.find((item) => item.id === 'copy-id')?.separatorBefore).toBe(true)
    expect(actions.find((item) => item.id === 'delete')?.danger).toBe(true)
  })

  it('已归档行把归档换成取消归档', () => {
    const actions = sessionRowActions({ archived: true }, handlers(), SESSION_ROW_ACTIONS)
    expect(actions.map((item) => item.id)).toEqual([
      'rename',
      'pin',
      'copy-id',
      'copy-link',
      'fork',
      'export',
      'unarchive',
      'delete',
    ])
  })

  it('已置顶行把置顶换成取消置顶', () => {
    const actions = sessionRowActions(
      { archived: false, pinned: true },
      handlers(),
      SESSION_ROW_ACTIONS,
    )
    expect(actions.map((item) => item.id)).toEqual([
      'rename',
      'unpin',
      'copy-id',
      'copy-link',
      'fork',
      'export',
      'archive',
      'delete',
    ])
  })

  it('run 透传会话 id 到对应回调', () => {
    const stubs = handlers()
    const actions = sessionRowActions({ archived: false }, stubs, SESSION_ROW_ACTIONS)
    actions.find((item) => item.id === 'rename')?.run('s1')
    actions.find((item) => item.id === 'delete')?.run('s2')
    actions.find((item) => item.id === 'pin')?.run('s3')
    actions.find((item) => item.id === 'copy-link')?.run('s4')
    expect(stubs.onRename).toHaveBeenCalledWith('s1')
    expect(stubs.onDelete).toHaveBeenCalledWith('s2')
    expect(stubs.onPin).toHaveBeenCalledWith('s3')
    expect(stubs.onCopyLink).toHaveBeenCalledWith('s4')
  })
})
