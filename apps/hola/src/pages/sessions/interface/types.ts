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

export interface ProviderFormValues {
  kind: ProviderItem['kind']
  label: string
  baseUrl: string
  model: string
  apiKey: string
  contextWindow: string
  maxOutput: string
  reasoning: boolean
  priority: string
  isDefault: boolean
  enabled: boolean
}
