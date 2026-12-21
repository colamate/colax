/**
 * @name session.branch.test.ts
 * @description 自动化测试：编辑分支标题
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { branchSessionTitle } from '../../../../../src/servers/widgets/session/session.branch.js'

describe('编辑分支标题', () => {
  it('保留源标题并追加分支后缀', () => {
    expect(branchSessionTitle('需求评审')).toBe('需求评审 分支')
    expect(branchSessionTitle('  需求评审  ')).toBe('需求评审 分支')
  })

  it('空白标题回退为新对话', () => {
    expect(branchSessionTitle('   ')).toBe('新对话 分支')
  })

  it('超长标题截断源部分并保持 255 字上限', () => {
    const title = branchSessionTitle('长'.repeat(300))
    expect(title.length).toBe(255)
    expect(title.endsWith(' 分支')).toBe(true)
  })
})
