/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
