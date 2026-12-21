/**
 * @name input-references.ts
 * @description 输入框中当前光标所在的 `@` 引用区间。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { SessionItem } from '../../../widgets/api/interface/sessions'
import type { WorkspaceEntry } from '../../../widgets/api/interface/workspace'

/** 输入框中当前光标所在的 `@` 引用区间。 */
export interface MentionRange {
  readonly start: number
  readonly end: number
  readonly query: string
}

/** 引用候选类型：文件、目录或会话。 */
export type ReferenceKind = 'file' | 'folder' | 'session'

/** 一条可插入输入框的引用候选。 */
export interface ReferenceCandidate {
  readonly id: string
  readonly kind: ReferenceKind
  readonly label: string
  readonly detail?: string
  /** 插入文本；文件/会话以空格结尾使补全关闭，目录以 `/` 结尾继续下钻。 */
  readonly insertText: string
  readonly drilldown: boolean
}

/** 引用菜单分组：文件/目录在前，会话在后。 */
export interface ReferenceGroup {
  readonly kind: 'file' | 'session'
  readonly label: string
  readonly items: readonly ReferenceCandidate[]
}

/**
 * 检测光标前是否处于 `@` 引用输入态。
 *
 * @param draft 完整草稿
 * @param caret 光标位置（0..draft.length）
 * @returns 命中的 `@` 区间与查询词；不在引用态返回 null
 */
export function mentionQuery(draft: string, caret: number): MentionRange | null {
  const end = Math.max(0, Math.min(caret, draft.length))
  const before = draft.slice(0, end)
  const at = before.lastIndexOf('@')
  if (at < 0) return null
  if (at > 0) {
    const previous = before[at - 1] ?? ''
    if (!/\s/.test(previous)) return null
  }
  const query = before.slice(at + 1)
  if (query.includes('@') || /[\s\n]/.test(query)) return null
  return { start: at, end, query }
}

/**
 * 把查询词拆成目录与文件名前缀，用于目录下钻。
 *
 * @param query `@` 后已输入的文本
 * @returns 目录（不含尾部 `/`）与当前层前缀
 */
export function splitDirectoryQuery(query: string): {
  directory: string | undefined
  prefix: string
} {
  const slash = query.lastIndexOf('/')
  if (slash < 0) return { directory: undefined, prefix: query }
  const raw = query.slice(0, slash).replace(/^\/+/, '')
  return {
    directory: raw === '' ? undefined : raw,
    prefix: query.slice(slash + 1),
  }
}

/** 生成稳定的会话引用 token。 */
export function sessionReferenceToken(id: string): string {
  return `@session:${id} `
}

/**
 * 从目录列举结果生成文件/目录候选。
 *
 * @param entries 当前目录条目
 * @param prefix 当前层文件名前缀过滤词
 */
export function fileReferenceCandidates(
  entries: readonly WorkspaceEntry[],
  prefix: string,
): ReferenceCandidate[] {
  const term = prefix.toLowerCase()
  return entries
    .filter((entry) => entry.kind === 'file' || entry.kind === 'directory')
    .filter((entry) => term === '' || entry.name.toLowerCase().includes(term))
    .map((entry) =>
      entry.kind === 'directory'
        ? {
            id: `folder:${entry.path}`,
            kind: 'folder' as const,
            label: entry.name,
            detail: entry.path,
            insertText: `@${entry.path}/`,
            drilldown: true,
          }
        : {
            id: `file:${entry.path}`,
            kind: 'file' as const,
            label: entry.name,
            detail: entry.path,
            insertText: `@${entry.path} `,
            drilldown: false,
          },
    )
}

/**
 * 从会话列表生成会话引用候选。
 *
 * @param sessions 可引用会话（含当前会话）
 * @param query 过滤词
 */
export function sessionReferenceCandidates(
  sessions: readonly SessionItem[],
  query: string,
): ReferenceCandidate[] {
  const term = query.toLowerCase()
  return sessions
    .filter(
      (session) =>
        term === '' ||
        session.title.toLowerCase().includes(term) ||
        session.id.toLowerCase().includes(term),
    )
    .map((session) => ({
      id: `session:${session.id}`,
      kind: 'session' as const,
      label: session.title,
      detail: `会话 · ${session.id.slice(0, 8)}`,
      insertText: sessionReferenceToken(session.id),
      drilldown: false,
    }))
}

/** 合并文件与会话候选并按“文件优先、会话在后”分组。 */
export function groupReferenceCandidates(
  files: readonly ReferenceCandidate[],
  sessions: readonly ReferenceCandidate[],
): ReferenceGroup[] {
  const groups: ReferenceGroup[] = []
  if (files.length > 0) groups.push({ kind: 'file', label: '文件与目录', items: files })
  if (sessions.length > 0) groups.push({ kind: 'session', label: '会话', items: sessions })
  return groups
}

/**
 * 把引用 token 插入草稿并返回新的光标位置。
 *
 * @param draft 原草稿
 * @param range 替换区间（`@` 起点到光标）
 * @param text 插入 token
 */
export function insertReference(
  draft: string,
  range: { start: number; end: number },
  text: string,
): { value: string; caret: number } {
  return {
    value: draft.slice(0, range.start) + text + draft.slice(range.end),
    caret: range.start + text.length,
  }
}
