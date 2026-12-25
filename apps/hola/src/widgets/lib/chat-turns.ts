/**
 * @name chat-turns.ts
 * @description 工具分类：决定过程组的汇总文案与行图标。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ChatMessage, ChatTool } from '@widget/api/interface/sessions'

/** 工具分类：决定过程组的汇总文案与行图标。 */
export type ToolCategory =
  | 'read'
  | 'readImage'
  | 'search'
  | 'write'
  | 'edit'
  | 'commands'
  | 'code'
  | 'webSearch'
  | 'webFetch'
  | 'subagents'
  | 'plan'
  | 'questions'
  | 'tools'

/** 单个分类的展示文案。 */
export interface ToolCategoryMeta {
  readonly key: ToolCategory
  /** 过程行标签，如“网页搜索”。 */
  readonly label: string
  /** 运行中的组标题，如“正在搜索网页”。 */
  readonly running: string
  /** 完成后的组标题，如“已搜索网页”。 */
  readonly done: string
}

const CATEGORY_META: Record<ToolCategory, ToolCategoryMeta> = {
  read: { key: 'read', label: '读取文件', running: '正在读取文件', done: '已读取文件' },
  readImage: { key: 'readImage', label: '读取图片', running: '正在读取图片', done: '已读取图片' },
  search: { key: 'search', label: '搜索代码', running: '正在搜索代码', done: '已搜索代码' },
  write: { key: 'write', label: '写入文件', running: '正在写入文件', done: '已写入文件' },
  edit: { key: 'edit', label: '编辑文件', running: '正在编辑文件', done: '修改了文件' },
  commands: { key: 'commands', label: '运行命令', running: '正在运行命令', done: '执行了命令' },
  code: { key: 'code', label: '运行代码', running: '正在运行代码', done: '运行了代码' },
  webSearch: { key: 'webSearch', label: '网页搜索', running: '正在搜索网页', done: '已搜索网页' },
  webFetch: { key: 'webFetch', label: '网页获取', running: '正在访问网页', done: '已访问网页' },
  subagents: {
    key: 'subagents',
    label: '子代理',
    running: '正在协调子代理',
    done: '已协调子代理',
  },
  plan: { key: 'plan', label: '更新计划', running: '正在更新计划', done: '更新了计划' },
  questions: {
    key: 'questions',
    label: '提问',
    running: '等待你的操作',
    done: '向用户提出了问题',
  },
  tools: { key: 'tools', label: '工具', running: '正在调用工具', done: '已调用工具' },
}

const NAME_CATEGORY: Record<string, ToolCategory> = {
  read: 'read',
  read_file: 'read',
  view_file: 'read',
  read_image: 'readImage',
  grep: 'search',
  glob: 'search',
  search: 'search',
  find: 'search',
  write: 'write',
  write_file: 'write',
  create_file: 'write',
  edit: 'edit',
  multi_edit: 'edit',
  apply_patch: 'edit',
  str_replace_editor: 'edit',
  bash: 'commands',
  pwsh: 'commands',
  shell: 'commands',
  terminal_send: 'commands',
  run_command: 'commands',
  run_code: 'code',
  web_search: 'webSearch',
  search_web: 'webSearch',
  web_fetch: 'webFetch',
  fetch: 'webFetch',
  subagent: 'subagents',
  subagent_fork: 'subagents',
  list_subagent_models: 'subagents',
  wait_agent: 'subagents',
  send_input: 'subagents',
  todo_write: 'plan',
  update_plan: 'plan',
  plan: 'plan',
  ask_user: 'questions',
  user_questions: 'questions',
  question: 'questions',
}

/** 一次工具调用所属的分类；未知工具归入“工具”。 */
export function categorizeTool(name: string): ToolCategoryMeta {
  return CATEGORY_META[NAME_CATEGORY[name] ?? 'tools']
}

/** 过程行：思考或工具调用。 */
export interface ProcessRow {
  readonly key: string
  readonly kind: 'reasoning' | 'tool'
  readonly message: ChatMessage
}

/** 一个连续的过程组：被回复或轮次边界截断。 */
export interface ProcessGroup {
  readonly key: string
  readonly rows: readonly ProcessRow[]
  readonly title: string
  readonly running: boolean
  readonly category: ToolCategoryMeta
  readonly toolCount: number
}

/** 轮次内按出现顺序排列的组与回复。 */
export type TurnPart =
  | { readonly kind: 'group'; readonly group: ProcessGroup }
  | { readonly kind: 'reply'; readonly message: ChatMessage }
  | { readonly kind: 'notice'; readonly message: ChatMessage }

/** 一轮助手工作：用户输入 + 过程组/回复 + 停止/失败标记。 */
export interface AssistantTurn {
  readonly key: string
  readonly user: ChatMessage | null
  readonly parts: readonly TurnPart[]
  readonly stopped: ChatMessage | null
  /** 持久化的失败事件；历史刷新后仍能说明本轮为何没有结果。 */
  readonly error: ChatMessage | null
  readonly startedAt: string
  readonly endedAt: string
  readonly durationMs: number | null
  readonly completed: boolean
  readonly toolCount: number
  readonly stepCount: number
  readonly lastReplyId: ChatMessage['id'] | null
}

/** 一轮的最终形态：用于轮次头与空结果提示。 */
export type TurnOutcome = 'running' | 'reply' | 'error' | 'stopped' | 'empty'

/**
 * 判定一轮最终是否给出了正文。
 *
 * 模型可能只产出思考/工具就结束（本轮无 assistant 文本），
 * 界面必须显式区分「还没跑完」「失败」「停止」与「跑完但没正文」，
 * 否则用户只会看到一个空白的“已完成”轮次。
 *
 * @param turn 已投影的轮次
 * @returns 轮次形态
 */
export function turnOutcome(turn: AssistantTurn): TurnOutcome {
  // 失败与停止优先于「进行中」：错误帧到达后界面必须立刻说明原因。
  if (turn.error !== null) return 'error'
  if (turn.stopped !== null) return 'stopped'
  if (!turn.completed) return 'running'
  if (turn.parts.some((part) => part.kind === 'reply')) return 'reply'
  return 'empty'
}

export type ConversationItem =
  | { readonly kind: 'turn'; readonly turn: AssistantTurn }
  | { readonly kind: 'notice'; readonly message: ChatMessage }

function timeOf(value: string): number {
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : 0
}

/** 单行摘要：折叠空白，便于 CSS 省略。 */
export function compactText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** 推理行的首行预览；没有内容时返回空串。 */
export function reasoningPreview(message: ChatMessage): string {
  const line = message.text.split('\n').map((item) => item.trim()).find((item) => item !== '')
  return line ?? ''
}

function argsOf(tool: ChatTool): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(tool.arguments)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function firstString(args: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = args[key]
    if (typeof value === 'string' && value.trim() !== '') return compactText(value)
    if (Array.isArray(value)) {
      const list = value.filter((item): item is string => typeof item === 'string')
      if (list.length > 0) return compactText(list.join('、'))
    }
  }
  return ''
}

/**
 * 工具行摘要：优先描述，其次命令、路径、URL 与查询词。
 *
 * @param tool 工具调用
 * @returns 单行摘要；无法解析时返回压缩后的原始参数
 */
export function toolSummary(tool: ChatTool): string {
  const args = argsOf(tool)
  const summary = firstString(args, [
    'description',
    'command',
    'file_path',
    'path',
    'url',
    'query',
    'queries',
    'pattern',
    'prompt',
  ])
  if (summary !== '') return summary
  return compactText(tool.arguments)
}

/** 工具耗时；结果未到达时返回 null。 */
export function toolDurationMs(message: ChatMessage): number | null {
  const finishedAt = message.tool?.finishedAt
  if (finishedAt === undefined) return null
  return Math.max(0, timeOf(finishedAt) - timeOf(message.createdAt))
}

function rankCategories(rows: readonly ProcessRow[]): Array<{ meta: ToolCategoryMeta; count: number }> {
  const counts = new Map<ToolCategory, number>()
  for (const row of rows) {
    if (row.kind !== 'tool') continue
    const meta = categorizeTool(row.message.tool?.name ?? row.message.text)
    counts.set(meta.key, (counts.get(meta.key) ?? 0) + 1)
  }
  const ranked: Array<{ meta: ToolCategoryMeta; count: number }> = []
  for (const [key, count] of counts) {
    const item = { meta: CATEGORY_META[key], count }
    const at = ranked.findIndex(
      (other) =>
        other.count < count || (other.count === count && other.meta.key > item.meta.key),
    )
    if (at === -1) ranked.push(item)
    else ranked.splice(at, 0, item)
  }
  return ranked
}

function joinDoneTitles(items: readonly ToolCategoryMeta[]): string {
  if (items.length === 0) return '已完成分析'
  if (items.length === 1) return items[0]?.done ?? '已完成分析'
  if (items.length === 2) {
    const [first, second] = items
    const tail = second?.done.startsWith('已') === true ? second.done.slice(1) : second?.done
    return `${first?.done ?? ''}并${tail ?? ''}`
  }
  const head = items.slice(0, 3).map((item) => item.done).join('，')
  return items.length > 3 ? `${head}等` : head
}

function finalizeGroup(key: string, rows: readonly ProcessRow[]): ProcessGroup {
  const ranked = rankCategories(rows)
  let runningTool: ProcessRow | undefined
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index]
    if (row?.kind === 'tool' && row.message.tool?.status === 'running') {
      runningTool = row
      break
    }
  }
  const runningCategory =
    runningTool === undefined
      ? null
      : categorizeTool(runningTool.message.tool?.name ?? runningTool.message.text)
  return {
    key,
    rows,
    title:
      runningCategory === null
        ? joinDoneTitles(ranked.map((item) => item.meta))
        : runningCategory.running,
    running: runningCategory !== null,
    category: runningCategory ?? ranked[0]?.meta ?? CATEGORY_META.tools,
    toolCount: ranked.reduce((total, item) => total + item.count, 0),
  }
}

/**
 * 把平铺消息投影为按轮次组织的对话。
 *
 * 与旧版“思考全部置顶、工具其次、正文最后”不同，这里保留模型真实顺序：
 * 思考/工具组成过程组，助手正文是阶段回复并截断过程组。
 *
 * @param messages 会话消息，按落库顺序
 * @param streaming 当前是否仍在生成；最后一轮视为进行中
 * @returns 对话条目
 */
export function buildConversation(
  messages: readonly ChatMessage[],
  streaming: boolean,
): ConversationItem[] {
  const items: ConversationItem[] = []
  let turn: {
    key: string
    user: ChatMessage | null
    parts: TurnPart[]
    stopped: ChatMessage | null
    error: ChatMessage | null
    startedAt: string
    endedAt: string
  } | null = null
  let rows: ProcessRow[] = []

  const flushGroup = (): void => {
    if (turn === null || rows.length === 0) {
      rows = []
      return
    }
    turn.parts.push({ kind: 'group', group: finalizeGroup(`group-${rows[0]?.key ?? ''}`, rows) })
    rows = []
  }

  const flushTurn = (): void => {
    flushGroup()
    if (turn === null) return
    const replies = turn.parts.filter(
      (part): part is Extract<TurnPart, { kind: 'reply' }> => part.kind === 'reply',
    )
    const leadingGroups = (() => {
      let count = 0
      for (const part of turn.parts) {
        if (part.kind === 'reply') break
        count += 1
      }
      return count
    })()
    const started = timeOf(turn.startedAt)
    const ended = timeOf(turn.endedAt)
    items.push({
      kind: 'turn',
      turn: {
        key: turn.key,
        user: turn.user,
        parts: turn.parts,
        stopped: turn.stopped,
        error: turn.error,
        startedAt: turn.startedAt,
        endedAt: turn.endedAt,
        durationMs: ended >= started ? ended - started : null,
        completed: true,
        toolCount: turn.parts.reduce(
          (total, part) => total + (part.kind === 'group' ? part.group.toolCount : 0),
          0,
        ),
        stepCount: replies.length + leadingGroups,
        lastReplyId: replies[replies.length - 1]?.message.id ?? null,
      },
    })
    turn = null
  }

  for (const message of messages) {
    if (message.role === 'notice') {
      // 历史里旧的压缩成功/进行中卡片不再回放，只保留压缩失败提示。
      if (message.notice?.kind === 'compaction' && message.notice.status !== 'error') {
        continue
      }
      if (turn === null) {
        turn = {
          key: `turn-${message.id}`,
          user: null,
          parts: [],
          stopped: null,
          error: null,
          startedAt: message.createdAt,
          endedAt: message.createdAt,
        }
      }
      flushGroup()
      turn.parts.push({ kind: 'notice', message })
      turn.endedAt = message.createdAt
      continue
    }
    if (message.role === 'user') {
      flushTurn()
      turn = {
        key: `turn-${message.id}`,
        user: message,
        parts: [],
        stopped: null,
        error: null,
        startedAt: message.createdAt,
        endedAt: message.createdAt,
      }
      continue
    }
    if (message.role === 'stopped') {
      if (turn === null) {
        items.push({ kind: 'notice', message })
        continue
      }
      flushGroup()
      turn.stopped = message
      turn.endedAt = message.createdAt
      continue
    }
    if (message.role === 'error') {
      if (turn === null) {
        items.push({ kind: 'notice', message })
        continue
      }
      // 失败原因独立挂在轮次上：即使本轮已有部分正文，也要把原因展示出来。
      flushGroup()
      turn.error = message
      turn.endedAt = message.createdAt
      continue
    }
    if (turn === null) {
      turn = {
        key: `turn-${message.id}`,
        user: null,
        parts: [],
        stopped: null,
        error: null,
        startedAt: message.createdAt,
        endedAt: message.createdAt,
      }
    }
    turn.endedAt = message.createdAt
    if (message.role === 'reasoning' || message.role === 'tool') {
      rows.push({ key: `row-${message.id}`, kind: message.role, message })
      continue
    }
    flushGroup()
    turn.parts.push({ kind: 'reply', message })
  }
  flushTurn()

  // 最后一轮在流式期间标记为未完成，供 UI 保持展开并显示实时用时。
  if (streaming && items.length > 0) {
    const last = items[items.length - 1]
    if (last?.kind === 'turn') {
      items[items.length - 1] = {
        kind: 'turn',
        turn: { ...last.turn, completed: false, durationMs: null },
      }
    }
  }

  return items
}

/** 一轮内可复制的回复正文。 */
export function turnText(turn: AssistantTurn): string {
  return turn.parts
    .filter((part): part is Extract<TurnPart, { kind: 'reply' }> => part.kind === 'reply')
    .map((part) => part.message.text)
    .join('\n\n')
}

/**
 * 判断失败轮次是否提供「继续」操作：仅超时/长时间无响应可续跑，
 * 认证、配置等错误重发也不会成功，避免误导用户。
 *
 * @param error 轮次的失败消息（可带稳定 code）
 * @param fallback 会话级兜底错误文案
 * @returns 可继续时返回 true
 */
export function isContinuableError(
  error: ChatMessage | null,
  fallback: string | null = null,
): boolean {
  if (error?.code === 'CHAT_TIMEOUT') return true
  return /超时|长时间无响应/.test(error?.text ?? fallback ?? '')
}

/** 对话里最后一条助手正文的消息 id，用于“重新生成”。 */
export function lastReplyId(conversation: readonly ConversationItem[]): ChatMessage['id'] | null {
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    const item = conversation[index]
    if (item?.kind === 'turn' && item.turn.lastReplyId !== null) return item.turn.lastReplyId
  }
  return null
}
