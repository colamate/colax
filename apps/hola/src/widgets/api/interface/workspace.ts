/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 右侧栏文件树的一行。 */
export interface WorkspaceEntry {
  readonly name: string
  readonly path: string
  readonly kind: 'file' | 'directory' | 'other'
  readonly hidden: boolean
}

/** 一层目录的列举结果。 */
export interface WorkspaceListing {
  readonly root: string
  readonly path: string
  readonly entries: WorkspaceEntry[]
}

/** 文件预览；二进制或超限时 content 为 null。 */
export interface WorkspaceFile {
  readonly path: string
  readonly name: string
  readonly size: number
  readonly content: string | null
  readonly binary: boolean
  readonly truncated: boolean
}
