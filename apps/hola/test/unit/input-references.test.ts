/**
 * @name input-references.test.ts
 * @description 自动化测试：@ 引用输入解析
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  fileReferenceCandidates,
  groupReferenceCandidates,
  insertReference,
  mentionQuery,
  sessionReferenceCandidates,
  sessionReferenceToken,
  splitDirectoryQuery,
} from '@/pages/sessions/lib/input-references'
import type { SessionItem } from '@/widgets/api/interface/sessions'

const sessions: SessionItem[] = [
  {
    id: 'session-1234567890',
    title: '设计评审',
    status: 'active',
    providerKind: null,
    model: null,
    reasoningEffort: null,
    contextWindow: null,
    maxOutput: null,
    projectId: null,
    workspaceDir: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'session-self',
    title: '当前会话',
    status: 'active',
    providerKind: null,
    model: null,
    reasoningEffort: null,
    contextWindow: null,
    maxOutput: null,
    projectId: null,
    workspaceDir: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
]

describe('@ 引用输入解析', () => {
  it('仅在空白后或行首的 @ 触发，并排除邮箱与已含空格的文本', () => {
    expect(mentionQuery('hello @src', 10)).toEqual({ start: 6, end: 10, query: 'src' })
    expect(mentionQuery('@', 1)).toEqual({ start: 0, end: 1, query: '' })
    expect(mentionQuery('a@b.com', 7)).toBeNull()
    expect(mentionQuery('hello @a b', 9)).toBeNull()
    expect(mentionQuery('hello @a', 6)).toBeNull()
  })

  it('拆分目录查询以支持下钻', () => {
    expect(splitDirectoryQuery('')).toEqual({ directory: undefined, prefix: '' })
    expect(splitDirectoryQuery('src/co')).toEqual({ directory: 'src', prefix: 'co' })
    expect(splitDirectoryQuery('/src/')).toEqual({ directory: 'src', prefix: '' })
    expect(splitDirectoryQuery('src/')).toEqual({ directory: 'src', prefix: '' })
  })

  it('生成文件/目录/会话候选并保持文件优先分组', () => {
    const files = fileReferenceCandidates(
      [
        { name: 'src', path: 'src', kind: 'directory', hidden: false },
        { name: 'README.md', path: 'README.md', kind: 'file', hidden: false },
      ],
      '',
    )
    expect(files.map((item) => item.insertText)).toEqual(['@src/', '@README.md '])
    expect(files[0]?.drilldown).toBe(true)
    const sessionsFound = sessionReferenceCandidates(sessions, '设计')
    expect(sessionsFound).toHaveLength(1)
    expect(sessionsFound[0]?.insertText).toBe(sessionReferenceToken('session-1234567890'))
    expect(sessionReferenceCandidates(sessions, '当前')).toHaveLength(1)
    const groups = groupReferenceCandidates(files, sessionsFound)
    expect(groups.map((group) => group.kind)).toEqual(['file', 'session'])
  })
})

describe('insertReference', () => {
  it('替换 @ 区间并把光标移动到插入文本末尾', () => {
    const draft = '请参考 @sr'
    const result = insertReference(draft, { start: 4, end: 7 }, '@src/ ')
    expect(result.value).toBe('请参考 @src/ ')
    expect(result.caret).toBe(result.value.length)
  })
})
