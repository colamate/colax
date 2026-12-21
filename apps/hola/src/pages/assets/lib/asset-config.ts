/**
 * @name asset-config.ts
 * @description 解析资产配置 JSON：空字符串视为未配置，非对象一律拒绝。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 解析资产配置 JSON：空字符串视为未配置，非对象一律拒绝。
 * 表单提交前校验用，错误信息由调用方展示。
 *
 * @param text 文本域原始输入
 * @returns 配置对象；空输入返回 undefined
 * @throws 输入非空且不是 JSON 对象时抛错
 */
export function parseConfig(text: string): Record<string, unknown> | undefined {
  if (text.trim() === '') {
    return undefined
  }
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('配置必须是 JSON 对象')
  }
  return parsed as Record<string, unknown>
}
