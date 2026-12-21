/**
 * @name useChatDraft.ts
 * @description 草稿跨会话持久化的 localStorage 键：会话 id → 未发送的草稿文本。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useRef, useState } from 'react'

import type { AttachmentDraft } from '@pages/sessions/interface/types'

/** 草稿跨会话持久化的 localStorage 键：会话 id → 未发送的草稿文本。 */
const DRAFT_STORE_KEY = 'colax.hola.draft.v1'

function readDraftStore(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DRAFT_STORE_KEY)
    if (raw === null || raw === '') {
      return {}
    }
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null) {
      return {}
    }
    const store: Record<string, string> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string' && value !== '') {
        store[key] = value
      }
    }
    return store
  } catch {
    return {}
  }
}

function writeDraftStore(store: Record<string, string>): void {
  try {
    localStorage.setItem(DRAFT_STORE_KEY, JSON.stringify(store))
  } catch {
    // 存储不可用时静默降级，草稿仍保留在内存中。
  }
}

export interface PendingChatTarget {
  projectId: string | null
  workspaceDir: string | null
}

/**
 * 草稿域：输入文本、待建会话目标与待发送附件。
 * 文本按会话持久化，切换会话不丢草稿；发送成功后由调用方清空。
 */
export function useChatDraft(options: { selectedId: string | null }): {
  draft: string
  setDraft: (draft: string) => void
  pendingChat: PendingChatTarget | null
  pendingAttachments: AttachmentDraft[]
  beginTarget: (projectId: string | null, workspaceDir: string | null) => void
  clearTarget: () => void
  addFiles: (files: FileList | readonly File[] | null) => void
  removeAttachment: (index: number) => void
  replaceAttachments: (attachments: AttachmentDraft[]) => void
} {
  const { selectedId } = options
  const [draft, setDraft] = useState(() =>
    selectedId === null ? '' : (readDraftStore()[selectedId] ?? ''),
  )
  const [pendingChat, setPendingChat] = useState<PendingChatTarget | null>(null)
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentDraft[]>([])

  // 切换会话时先存旧草稿再读新草稿；发送已提前清空，存的总是最新值。
  // 用 ref 拿当前文本，避免把“切换到新会话”这次 setDraft('') 误存到旧会话。
  const selectedRef = useRef<string | null>(selectedId)
  const draftRef = useRef(draft)
  draftRef.current = draft
  useEffect(() => {
    if (selectedRef.current === selectedId) {
      return
    }
    const previous = selectedRef.current
    selectedRef.current = selectedId
    if (previous !== null) {
      const store = readDraftStore()
      if (draftRef.current === '') {
        delete store[previous]
      } else {
        store[previous] = draftRef.current
      }
      writeDraftStore(store)
    }
    setDraft(selectedId === null ? '' : (readDraftStore()[selectedId] ?? ''))
    // selectedId 变化时只跑一次；draft 经 ref 读取，不进依赖。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  /** 新对话草稿：不落库，首次发送时才创建会话，避免误点产生空记录。 */
  const beginTarget = (projectId: string | null, workspaceDir: string | null): void => {
    setPendingChat({ projectId, workspaceDir })
    setPendingAttachments([])
    setDraft('')
  }

  /** 切换会话时清理草稿区，目标会话的草稿由上面的切换 effect 载入。 */
  const clearTarget = (): void => {
    setPendingChat(null)
    setPendingAttachments([])
    setDraft('')
  }

  const addFiles = (files: FileList | readonly File[] | null): void => {
    if (files === null) return
    const list = Array.from(files)
    if (list.length === 0) return
    const next = list.map((file) => {
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      return {
        localId,
        name: file.name,
        path: file.name,
        kind: (file.type.startsWith('image/') ? 'image' : 'file') as AttachmentDraft['kind'],
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
      }
    })
    setPendingAttachments((current) => [...current, ...next])
    for (const [index, file] of list.entries()) {
      const entry = next[index]
      if (entry === undefined) continue
      const reader = new FileReader()
      reader.addEventListener('load', () => {
        const result = typeof reader.result === 'string' ? reader.result : ''
        const comma = result.indexOf(',')
        if (comma < 0) return
        const dataBase64 = result.slice(comma + 1)
        setPendingAttachments((current) =>
          current.map((item) =>
            item.localId === entry.localId
              ? {
                  ...item,
                  dataBase64,
                  ...(item.kind === 'image' ? { previewUrl: result } : {}),
                }
              : item,
          ),
        )
      })
      reader.readAsDataURL(file)
    }
  }

  /** 移除待发送附件。 */
  const removeAttachment = (index: number): void => {
    setPendingAttachments((current) => current.filter((_, i) => i !== index))
  }

  /** 整单替换附件（发送后清空落库结果用）。 */
  const replaceAttachments = (attachments: AttachmentDraft[]): void => {
    setPendingAttachments([...attachments])
  }

  return {
    draft,
    setDraft,
    pendingChat,
    pendingAttachments,
    beginTarget,
    clearTarget,
    addFiles,
    removeAttachment,
    replaceAttachments,
  }
}
