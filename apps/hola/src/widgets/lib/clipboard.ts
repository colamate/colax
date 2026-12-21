/**
 * @name clipboard.ts
 * @description 复制文本到剪贴板；失败时 toast 提示手动选择。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { toast } from 'sonner'

/**
 * 复制文本到剪贴板；失败时 toast 提示手动选择。
 * 剪贴板不可用时不抛异常。
 */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('已复制')
  } catch {
    toast.error('复制失败，请手动选择文本')
  }
}
