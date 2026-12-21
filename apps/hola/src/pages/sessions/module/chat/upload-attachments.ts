/**
 * @name upload-attachments.ts
 * @description 把待发送附件上传到会话并返回可持久化的附件引用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { api } from '../../../../widgets/api/api'
import type { ChatAttachment } from '../../../../widgets/api/interface/sessions'
import type { AttachmentDraft } from '../../interface/types'

/**
 * 把待发送附件上传到会话并返回可持久化的附件引用。
 * 任一附件尚未读取完成或上传失败时抛错，保留草稿供用户重试。
 *
 * @param sessionId 目标会话 id
 * @param drafts 草稿附件（需含 dataBase64）
 */
export async function uploadPendingAttachments(
  sessionId: string,
  drafts: readonly AttachmentDraft[],
): Promise<ChatAttachment[]> {
  const uploaded: ChatAttachment[] = []
  for (const draft of drafts) {
    if (draft.kind === 'link') {
      uploaded.push({ name: draft.name, kind: 'link' })
      continue
    }
    if (draft.dataBase64 === undefined || draft.dataBase64 === '') {
      throw new Error(`附件「${draft.name}」尚未读取完成，请稍后重试`)
    }
    const result = await api.uploadSessionFile(sessionId, {
      name: draft.name,
      mimeType: draft.mimeType ?? 'application/octet-stream',
      dataBase64: draft.dataBase64,
    })
    uploaded.push({
      fileId: result.file.id,
      name: result.file.name,
      kind: draft.kind,
      size: result.file.size,
    })
  }
  return uploaded
}
