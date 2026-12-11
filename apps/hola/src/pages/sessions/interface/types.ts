/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ProviderItem } from '../../../widgets/api/interface/providers'

/** 会话页私有类型：附件草稿、项目表单、确认框与设置抽屉共享类型。 */

export interface AttachmentDraft {
  name: string
  path: string
  kind: 'file' | 'image' | 'link'
}

export interface ProjectValues {
  name: string
  path: string
  description?: string
}

export interface PendingConfirm {
  title: string
  description: string
  confirmText: string
  onConfirm: () => Promise<void> | void
}

/** 设置抽屉的五个分区。 */
export type SettingsTab = 'account' | 'appearance' | 'providers' | 'extensions' | 'programs'

/** 表单中的模型目录条目：名称 + 单模型容量覆盖（null 表示继承供应商级）。 */
export interface ProviderModelFormItem {
  model: string
  contextWindow: number | null
  maxOutput: number | null
}

export interface ProviderFormValues {
  kind: ProviderItem['kind']
  label: string
  baseUrl: string
  model: string
  apiKey: string
  /** 服务端环境变量名；留空表示不使用环境后备。 */
  apiKeyEnv: string
  /** 兼容开关 JSON 文本；空表示未配置，提交时解析校验。 */
  compatText: string
  /** 模型目录（草稿，带容量）；新建时可空，服务端用默认模型种子。 */
  models: ProviderModelFormItem[]
  /** 建档来源的厂商 id；手动填写为 null。 */
  vendorId: string | null
  contextWindow: string
  maxOutput: string
  reasoning: boolean
  priority: string
  isDefault: boolean
  enabled: boolean
}
