/**
 * @name chat.export.ts
 * @description 会话导出格式：Markdown 便于阅读分享，JSON 便于二次处理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { getSession } from '@widget/session/session.service.js'
import { listChatMessages } from '@widget/chat/chat.history.js'
import type { ChatMessage, ChatNotice } from '@widget/chat/chat.types.js'

/** 会话导出格式：Markdown 便于阅读分享，JSON 便于二次处理。 */
export type SessionExportFormat = 'markdown' | 'json'

/** 导出结果：正文、建议文件名与 MIME 类型。 */
export interface SessionExportResult {
  readonly content: string
  readonly filename: string
  readonly asciiFilename: string
  readonly mimeType: string
}

/** 导出所需的会话投影；只声明导出会用到的列，便于纯函数单测。 */
export interface ExportableSession {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly pinned: boolean
  readonly providerKind: string | null
  readonly model: string | null
  readonly reasoningEffort: string | null
  readonly workspaceDir: string | null
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  readonly goalText: string | null
  readonly goalStatus: string | null
  readonly planMode: boolean
  readonly planDocument: string | null
  readonly planStatus: string | null
  readonly createdAt: Date | string
  readonly updatedAt: Date | string
}

const MIME_TYPES: Record<SessionExportFormat, string> = {
  markdown: 'text/markdown; charset=utf-8',
  json: 'application/json; charset=utf-8',
}

const EXTENSIONS: Record<SessionExportFormat, string> = {
  markdown: 'md',
  json: 'json',
}

/**
 * 生成导出文件名：去除路径分隔符与控制字符，空标题回退 `session`。
 *
 * @param title 会话标题
 * @param format 导出格式
 * @returns 带扩展名的安全文件名
 */
export function sessionExportFilename(title: string, format: SessionExportFormat): string {
  let cleaned = ''
  for (const char of title) {
    const code = char.codePointAt(0) ?? 0
    if (code < 0x20 || code === 0x7f) continue
    cleaned += '\\/:*?"<>|'.includes(char) ? ' ' : char
  }
  const base = cleaned.replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${base === '' ? 'session' : base}.${EXTENSIONS[format]}`
}

/**
 * 读取会话全部消息（历史接口单页上限 200，这里循环向前翻页后按时间升序合并）。
 *
 * @param ownerId 会话归属用户
 * @param session 会话投影
 * @returns 按时间升序排列的全部消息
 */
export async function collectSessionMessages(
  ownerId: string,
  session: ExportableSession,
): Promise<ChatMessage[]> {
  const pages: ChatMessage[][] = []
  let before: number | undefined
  for (;;) {
    const page = await listChatMessages(ownerId, session, {
      limit: 200,
      ...(before === undefined ? {} : { before }),
    })
    pages.unshift(page.messages)
    if (!page.hasMore || page.nextCursor === null) {
      break
    }
    before = page.nextCursor
  }
  return pages.flat()
}

/**
 * 构造 Markdown 会话记录。
 *
 * @param session 会话投影
 * @param messages 按时间升序的消息
 * @param exportedAt 导出时间
 * @returns Markdown 正文
 */
export function renderSessionMarkdown(
  session: ExportableSession,
  messages: readonly ChatMessage[],
  exportedAt: Date,
): string {
  const lines: string[] = [`# ${session.title}`, '']
  lines.push(`> 会话 ID：${session.id}`)
  lines.push(`> 导出时间：${exportedAt.toISOString()}`)
  const model = [session.providerKind, session.model].filter((part) => part !== null).join(' / ')
  if (model !== '') {
    lines.push(`> 模型：${model}`)
  }
  if (session.reasoningEffort !== null) {
    lines.push(`> 推理等级：${session.reasoningEffort}`)
  }
  if (session.workspaceDir !== null) {
    lines.push(`> 工作目录：${session.workspaceDir}`)
  }
  lines.push(`> 状态：${session.status === 'archived' ? '已归档' : '活跃'}`)
  if (session.goalText !== null) {
    lines.push(`> 目标：${session.goalText}${session.goalStatus === 'paused' ? '（已暂停）' : ''}`)
  }
  lines.push('')
  if (session.planDocument !== null && session.planDocument.trim() !== '') {
    lines.push('## 计划文档', '', session.planDocument, '')
  }
  lines.push('## 对话', '')
  if (messages.length === 0) {
    lines.push('_（暂无消息）_', '')
    return lines.join('\n')
  }
  for (const message of messages) {
    lines.push(...renderMessageMarkdown(message), '')
  }
  return lines.join('\n')
}

function renderMessageMarkdown(message: ChatMessage): string[] {
  const time = `_${message.createdAt}_`
  if (message.role === 'user') {
    const lines = [`### 用户`, '']
    if (message.text !== '') {
      lines.push(message.text, '')
    }
    if (message.attachments !== undefined && message.attachments.length > 0) {
      lines.push(`附件：${message.attachments.map((item) => `\`${item.name}\``).join('、')}`, '')
    }
    lines.push(time)
    return lines
  }
  if (message.role === 'assistant') {
    const header = message.model === undefined ? '### 助手' : `### 助手 · ${message.model}`
    return [header, '', message.text === '' ? '_（空回复）_' : message.text, '', time]
  }
  if (message.role === 'reasoning') {
    return ['### 思考过程', '', message.text, '', time]
  }
  if (message.role === 'tool') {
    const tool = message.tool
    const name = tool?.name ?? message.text ?? '工具'
    const lines = [`### 工具 · ${name}`, '']
    if (tool?.arguments !== undefined && tool.arguments !== '') {
      lines.push('参数：', '', codeFence(tool.arguments, 'json'), '')
    }
    if (tool?.output !== undefined && tool.output !== '') {
      lines.push(tool.isError === true ? '错误输出：' : '输出：', '')
      lines.push(codeFence(tool.output, ''), '')
    } else if (tool?.status === 'running') {
      lines.push('_执行中（导出时尚未返回结果）_', '')
    }
    lines.push(time)
    return lines
  }
  if (message.role === 'stopped') {
    return ['### 已停止', '', message.text, '', time]
  }
  if (message.role === 'error') {
    return ['### 错误', '', message.text, '', time]
  }
  return renderNoticeMarkdown(message.notice, message.text, time)
}

function renderNoticeMarkdown(
  notice: ChatNotice | undefined,
  fallback: string,
  time: string,
): string[] {
  const title = notice?.title ?? fallback
  const lines = [`### 通知 · ${title}`, '']
  if (notice?.detail !== undefined && notice.detail !== '') {
    lines.push(notice.detail, '')
  }
  if (notice?.instructions !== undefined && notice.instructions !== '') {
    lines.push(codeFence(notice.instructions, ''), '')
  }
  if (notice?.files !== undefined && notice.files.length > 0) {
    lines.push('变更文件：', '')
    for (const file of notice.files) {
      lines.push(`- \`${file.path}\`（+${file.added} / -${file.removed}）`)
    }
    lines.push('')
  }
  if (notice?.delivered !== undefined && notice.delivered.length > 0) {
    lines.push('交付文件：', '')
    for (const file of notice.delivered) {
      lines.push(`- \`${file.path}\``)
    }
    lines.push('')
  }
  lines.push(time)
  return lines
}

/** 根据正文中最长反引号串选择安全围栏长度，避免正文提前闭合代码块。 */
function codeFence(content: string, language: string): string {
  const runs = content.match(/`+/g) ?? []
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0)
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return `${fence}${language}\n${content}\n${fence}`
}

/**
 * 构造 JSON 导出正文。
 *
 * @param session 会话投影
 * @param messages 按时间升序的消息
 * @param exportedAt 导出时间
 * @returns 格式化后的 JSON 字符串
 */
export function renderSessionJson(
  session: ExportableSession,
  messages: readonly ChatMessage[],
  exportedAt: Date,
): string {
  return JSON.stringify(
    {
      format: 'hola.session.export',
      version: 1,
      exportedAt: exportedAt.toISOString(),
      session: {
        id: session.id,
        title: session.title,
        status: session.status,
        pinned: session.pinned,
        providerKind: session.providerKind,
        model: session.model,
        reasoningEffort: session.reasoningEffort,
        workspaceDir: session.workspaceDir,
        goalText: session.goalText,
        goalStatus: session.goalStatus,
        planMode: session.planMode,
        planDocument: session.planDocument,
        planStatus: session.planStatus,
        createdAt: toIso(session.createdAt),
        updatedAt: toIso(session.updatedAt),
      },
      messages,
    },
    null,
    2,
  )
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value
}

/**
 * 组装会话导出结果（纯函数，便于单测）。
 *
 * @param session 会话投影
 * @param messages 按时间升序的消息
 * @param format 导出格式
 * @param exportedAt 导出时间，缺省为当前时间
 * @returns 正文、文件名与 MIME
 */
export function buildSessionExportResult(
  session: ExportableSession,
  messages: readonly ChatMessage[],
  format: SessionExportFormat,
  exportedAt: Date = new Date(),
): SessionExportResult {
  return {
    content:
      format === 'json'
        ? renderSessionJson(session, messages, exportedAt)
        : renderSessionMarkdown(session, messages, exportedAt),
    filename: sessionExportFilename(session.title, format),
    asciiFilename: `session.${EXTENSIONS[format]}`,
    mimeType: MIME_TYPES[format],
  }
}

/**
 * 按会话归属导出会话日志；他人会话按 404 处理。
 *
 * @param ownerId 会话归属用户
 * @param sessionId 会话 id
 * @param format 导出格式
 * @returns 可下载的导出内容
 */
export async function exportSession(
  ownerId: string,
  sessionId: string,
  format: SessionExportFormat,
): Promise<SessionExportResult> {
  const session = await getSession(ownerId, sessionId)
  const messages = await collectSessionMessages(ownerId, session)
  return buildSessionExportResult(session, messages, format)
}
