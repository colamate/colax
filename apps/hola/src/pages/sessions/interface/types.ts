/**
 * @name types.ts
 * @description 会话页私有类型：附件草稿、项目表单、确认框与设置抽屉共享类型。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ModelModality, ProviderItem } from '@widget/api/interface/providers'

/** 会话页私有类型：附件草稿、项目表单、确认框与设置抽屉共享类型。 */

export interface AttachmentDraft {
  name: string
  path: string
  kind: 'file' | 'image' | 'link'
  /** 本地临时 id：异步读取文件字节后用于回填。 */
  localId?: string
  mimeType?: string
  size?: number
  dataBase64?: string
  previewUrl?: string
}

/** 会话模型参数：模型 + 推理等级 + 上下文 + 输出上限。 */
export interface ModelSelection {
  providerKind: 'openai' | 'anthropic' | 'deepseek' | 'custom' | null
  model: string | null
  reasoningEffort: 'off' | 'low' | 'medium' | 'high' | 'max' | null
  contextWindow: number | null
  maxOutput: number | null
}

/** 未做任何模型覆盖的默认选择：新会话创建后跟随默认供应商。 */
export const EMPTY_MODEL_SELECTION: ModelSelection = {
  providerKind: null,
  model: null,
  reasoningEffort: null,
  contextWindow: null,
  maxOutput: null,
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

/** 设置抽屉的分区。 */
export type SettingsTab =
  | 'general'
  | 'account'
  | 'appearance'
  | 'capabilities'
  | 'providers'
  | 'models'
  | 'extensions'
  | 'automations'
  | 'webcli'
  | 'programs'
  | 'about'

export type { PermissionPresetId } from '@common/config/permissions'

/** 表单中的模型目录条目：名称 + 容量、价格、启停与输入类型（null 表示继承/未设置）。 */
export interface ProviderModelFormItem {
  model: string
  contextWindow: number | null
  maxOutput: number | null
  inputPrice: number | null
  outputPrice: number | null
  enabled: boolean
  modalities: ModelModality[]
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
  /** 模型目录（草稿，带容量/价格/启停/输入类型）；新建时可空。 */
  models: ProviderModelFormItem[]
  /** 建档来源的厂商 id；手动填写为 null。 */
  vendorId: string | null
  enabled: boolean
}
