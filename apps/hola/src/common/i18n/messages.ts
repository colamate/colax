/**
 * @name messages.ts
 * @description 对话核心文案字典；中英键集合必须保持一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type Locale = 'zh' | 'en'

/** 对话核心文案字典；中英键集合必须保持一致。 */
export const MESSAGES = {
  zh: {
    'common.copy': '复制',
    'common.quote': '引用',
    'common.cancel': '取消',
    'chat.loadOlder': '加载更早消息',
    'chat.loadingOlder': '正在加载更早消息…',
    'chat.queued': '排队中',
    'chat.copyUser': '复制用户消息',
    'chat.editUser': '编辑消息',
    'chat.editHint': '重新发送将创建分支会话，原会话保持不变',
    'chat.resend': '重新发送',
    'chat.sending': '发送中…',
    'chat.copyAi': '复制 AI 消息',
    'chat.regenerate': '重新生成',
    'chat.model': '模型',
    'chat.token': 'Token',
    'chat.outputSpeed': '输出',
    'chat.tools': '个工具',
    'chat.running': '正在生成',
    'chat.error': '运行失败',
    'chat.stopped': '已停止',
    'chat.empty': '未返回正文',
    'chat.done': '已完成',
    'chat.completedIn': '完成',
    'stats.calls': '次模型调用',
    'stats.cacheHit': '缓存命中',
    'notice.running': '进行中',
    'notice.done': '已完成',
    'notice.error': '失败',
  },
  en: {
    'common.copy': 'Copy',
    'common.quote': 'Quote',
    'common.cancel': 'Cancel',
    'chat.loadOlder': 'Load older messages',
    'chat.loadingOlder': 'Loading older messages…',
    'chat.queued': 'Queued',
    'chat.copyUser': 'Copy user message',
    'chat.editUser': 'Edit message',
    'chat.editHint': 'Sending creates a branch; the original session stays unchanged',
    'chat.resend': 'Send again',
    'chat.sending': 'Sending…',
    'chat.copyAi': 'Copy AI message',
    'chat.regenerate': 'Regenerate',
    'chat.model': 'Model',
    'chat.token': 'Token',
    'chat.outputSpeed': 'Output',
    'chat.tools': 'tools',
    'chat.running': 'Generating',
    'chat.error': 'Failed',
    'chat.stopped': 'Stopped',
    'chat.empty': 'No content',
    'chat.done': 'Completed',
    'chat.completedIn': 'Completed in',
    'stats.calls': 'model calls',
    'stats.cacheHit': 'Cache hit',
    'notice.running': 'Running',
    'notice.done': 'Done',
    'notice.error': 'Failed',
  },
} as const

export type MessageKey = keyof (typeof MESSAGES)['zh']

/**
 * 按当前语言与参数取文案；缺失键回退到中文。
 *
 * @param locale 语言
 * @param key 字典键
 * @param params 可选插值参数（`{name}`）
 * @returns 译文
 */
export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const template: string = MESSAGES[locale][key] ?? MESSAGES.zh[key]
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}

/** 解析语言偏好；未知值回退中文。 */
export function parseLocale(value: unknown): Locale {
  return value === 'en' ? 'en' : 'zh'
}
