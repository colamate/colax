/**
 * @name markdown-links.ts
 * @description Markdown 中指向工作区文件的链接目标。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Markdown 中指向工作区文件的链接目标。 */
export interface FileLinkTarget {
  readonly path: string
  readonly line: number | null
}

const EXTERNAL = /^(?:https?:|mailto:|tel:|data:|javascript:)/i

/**
 * 解析 Markdown 链接中的本地文件路径与行号。
 * 支持 `path#L12`、`path#L12-L20`、`path:12` 以及 `file://` 前缀；
 * HTTP(S)、锚点与空链接返回 null。
 *
 * @param href 链接原始地址
 * @returns 文件路径与可选行号；不是本地文件链接时返回 null
 */
export function parseFileLink(href: string): FileLinkTarget | null {
  const trimmed = href.trim()
  if (trimmed === '' || trimmed.startsWith('#') || EXTERNAL.test(trimmed)) return null
  let raw = trimmed.startsWith('file://') ? trimmed.slice('file://'.length) : trimmed
  let line: number | null = null
  const hashMatch = /#L(\d+)(?:-L?\d+)?$/i.exec(raw)
  if (hashMatch !== null) {
    line = Number(hashMatch[1])
    raw = raw.slice(0, hashMatch.index)
  } else {
    const colonMatch = /:(\d+)$/.exec(raw)
    if (colonMatch !== null && colonMatch.index > 1) {
      line = Number(colonMatch[1])
      raw = raw.slice(0, colonMatch.index)
    }
  }
  try {
    raw = decodeURIComponent(raw)
  } catch {
    // 百分号不完整时保留原文，交给右侧栏按真实路径报错。
  }
  const path = raw.replace(/^\.\//, '').trim()
  if (path === '') return null
  return {
    path,
    line: line !== null && Number.isFinite(line) && line > 0 ? line : null,
  }
}

/**
 * 判断正文行内代码是否像工作区文件引用（如 `src/index.ts`、`README.md:12`）。
 * 只接受无空白、带路径分隔符或文件扩展名的 token，避免把普通代码词变成链接。
 *
 * @param text 行内 code 文本
 * @returns 文件路径与可选行号；不像文件引用时返回 null
 */
export function parseInlineCodeFile(text: string): FileLinkTarget | null {
  const value = text.trim()
  if (value === '' || /\s/.test(value) || EXTERNAL.test(value)) return null
  const hasSlash = value.includes('/')
  const hasExtension = /\.[A-Za-z0-9]{1,12}(?::\d+)?$/.test(value)
  if (!hasSlash && !hasExtension) return null
  return parseFileLink(value)
}
