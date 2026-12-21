/**
 * @name attachment-images.ts
 * @description 取得附件的鉴权图片 URL（object URL），按 sessionId:fileId 缓存并复用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { api } from '../../../../widgets/api/api'

const cache = new Map<string, Promise<string>>()

/**
 * 取得附件的鉴权图片 URL（object URL），按 sessionId:fileId 缓存并复用。
 * 失败时从缓存移除，下一次渲染可重试。
 */
export function loadAttachmentImageUrl(sessionId: string, fileId: string): Promise<string> {
  const key = `${sessionId}:${fileId}`
  const existing = cache.get(key)
  if (existing !== undefined) return existing
  const pending = api
    .fetchSessionFileBlob(sessionId, fileId)
    .then((blob) => URL.createObjectURL(blob))
  cache.set(key, pending)
  void pending.catch(() => {
    cache.delete(key)
  })
  return pending
}

/** 释放全部附件图片 object URL（退出登录或页面卸载时调用）。 */
export function clearAttachmentImageCache(): void {
  for (const pending of cache.values()) {
    void pending.then((url) => URL.revokeObjectURL(url)).catch(() => undefined)
  }
  cache.clear()
}
