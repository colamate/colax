/**
 * @name chat.deliverables.ts
 * @description 把一次工具调用投影为变更文件条目：解析路径并从 diff/参数估算增删行数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export interface DeliverableFile {
  readonly path: string
  readonly added: number
  readonly removed: number
}

const MUTATING_TOOLS = new Set([
  'write',
  'write_file',
  'create_file',
  'edit',
  'multi_edit',
  'apply_patch',
  'str_replace_editor',
  'replace_file_content',
])

const PATH_KEYS = ['path', 'file_path', 'filePath', 'filename', 'target_file', 'file'] as const

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function pathOf(args: Record<string, unknown>, output: string): string | null {
  for (const key of PATH_KEYS) {
    const value = args[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  const patch = /\*\*\* (?:Update|Add) File: ([^\n]+)/.exec(output)
  if (patch?.[1] !== undefined) return patch[1].trim()
  return null
}

function lineCount(value: string): number {
  return value === '' ? 0 : value.split('\n').length
}

/**
 * 把一次工具调用投影为变更文件条目：解析路径并从 diff/参数估算增删行数。
 * 失败结果、非写文件工具或缺少路径时返回 null。
 */
export function toolCallDeliverable(
  name: string,
  rawArgs: string,
  output: string,
  isError: boolean,
): DeliverableFile | null {
  if (isError) return null
  const lower = name.toLowerCase()
  if (!MUTATING_TOOLS.has(lower)) return null
  const args = parseArgs(rawArgs)
  const path = pathOf(args, output)
  if (path === null) return null
  let added = 0
  let removed = 0
  for (const line of output.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) continue
    if (line.startsWith('+')) added += 1
    else if (line.startsWith('-')) removed += 1
  }
  if (added === 0 && removed === 0) {
    const content = args.content ?? args.text ?? args.contents
    if (typeof content === 'string') {
      added = lineCount(content)
    } else if (typeof args.new_string === 'string' || typeof args.old_string === 'string') {
      added = typeof args.new_string === 'string' ? lineCount(args.new_string) : 0
      removed = typeof args.old_string === 'string' ? lineCount(args.old_string) : 0
    }
  }
  return { path, added, removed }
}

/** 把显式交付类工具（工具名含 deliver）解析为交付文件路径。 */
export function toolCallDelivered(name: string, rawArgs: string): string | null {
  if (!name.toLowerCase().includes('deliver')) return null
  const args = parseArgs(rawArgs)
  for (const key of PATH_KEYS) {
    const value = args[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return null
}

/** 合并同一路径的多次修改行数。 */
export function mergeDeliverable(map: Map<string, DeliverableFile>, file: DeliverableFile): void {
  const existing = map.get(file.path)
  map.set(
    file.path,
    existing === undefined
      ? file
      : {
          path: file.path,
          added: existing.added + file.added,
          removed: existing.removed + file.removed,
        },
  )
}
