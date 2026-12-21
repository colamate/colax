/**
 * @name export.ts
 * @description 导出格式展示文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { SessionExportFormat } from '../../../widgets/api/interface/sessions'

/** 导出格式展示文案。 */
export const EXPORT_FORMAT_LABELS: Record<SessionExportFormat, string> = {
  markdown: 'Markdown',
  json: 'JSON',
}

/**
 * 生成前端下载文件名：与后端保持同一清洗规则，移除非法路径字符。
 *
 * @param title 会话标题
 * @param format 导出格式
 * @returns 带扩展名的安全文件名
 */
export function exportFilename(title: string, format: SessionExportFormat): string {
  let cleaned = ''
  for (const char of title) {
    const code = char.codePointAt(0) ?? 0
    if (code < 0x20 || code === 0x7f) continue
    cleaned += '\\/:*?"<>|'.includes(char) ? ' ' : char
  }
  const base = cleaned
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${base === '' ? 'session' : base}.${format === 'json' ? 'json' : 'md'}`
}

/** 导出内容对应的 MIME 类型。 */
export function exportMimeType(format: SessionExportFormat): string {
  return format === 'json' ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8'
}

/** `/export` 参数解析结果。 */
export type ExportCommandParse =
  | { readonly ok: true; readonly format: SessionExportFormat }
  | { readonly ok: false; readonly message: string }

/**
 * 解析 `/export` 的可选格式参数：缺省 Markdown，支持 md / markdown / json。
 *
 * @param args 命令参数原文
 */
export function parseExportCommandArg(args: string): ExportCommandParse {
  const normalized = args.trim().toLowerCase()
  if (normalized === '' || normalized === 'markdown' || normalized === 'md') {
    return { ok: true, format: 'markdown' }
  }
  if (normalized === 'json') {
    return { ok: true, format: 'json' }
  }
  return { ok: false, message: '用法：/export [markdown|json]' }
}
