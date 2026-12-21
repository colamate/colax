/**
 * @name quote.ts
 * @description 把选中的消息文本格式化为 Markdown 引用块，并拼接到现有草稿后。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 把选中的消息文本格式化为 Markdown 引用块，并拼接到现有草稿后。
 *
 * @param draft 当前输入框草稿
 * @param text 选中的消息文本
 * @returns 新的草稿；text 为空时原样返回
 */
export function appendQuote(draft: string, text: string): string {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  if (normalized === '') return draft
  const quoted = normalized
    .split('\n')
    .map((line) => (line === '' ? '>' : `> ${line}`))
    .join('\n')
  const prefix = draft.trim() === '' ? '' : `${draft.trimEnd()}\n\n`
  return `${prefix}${quoted}\n\n`
}
