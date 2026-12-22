/**
 * @name ui-text.ts
 * @description 附件类型标签；会话配置与附件 chips 共用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { AttachmentDraft } from '@pages/sessions/interface/types'

/** 附件类型标签；会话配置与附件 chips 共用。 */
export const KIND_LABELS: Record<AttachmentDraft['kind'], string> = {
  file: '文件',
  image: '图片',
  link: '链接',
}

/** 空态建议卡：点击只填入输入框，不直接发送。 */
export const SUGGESTIONS = [
  '你好，介绍一下你自己',
  '帮我梳理这个项目的结构',
  '给我一个今天的工作计划',
  '解释一下这段报错',
]

/** AI 产品占位入口：能力上线前只做敬请期待展示。 */
export const AI_PRODUCTS = [
  { name: '桌面 AI 助手', description: '在桌面端随时唤起，读取当前窗口与文件上下文。' },
  { name: 'AI 网络助手', description: '浏览网页时解释页面、提炼要点并生成操作建议。' },
  { name: 'AI 搜索', description: '聚合多来源检索并给出带引用的答案。' },
]
