/**
 * @name types.ts
 * @description 资产页私有类型：页签、资产种别、市场插件与表单值约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { McpServerItem, SkillItem } from '@widget/api/interface/assets'

/** 资产页私有类型：页签、资产种别、市场插件与表单值约束。 */

export type AssetTab = 'agents' | 'skills' | 'mcps' | 'plugins' | 'market' | 'hub'

export type AssetKind = 'skill' | 'mcp' | 'agent'

export type PluginConfigValue = string | boolean

export interface PluginConfigField {
  readonly key: string
  readonly label: string
  readonly kind: 'text' | 'number' | 'boolean' | 'select'
  readonly placeholder?: string
  readonly description?: string
  readonly defaultValue: PluginConfigValue
  readonly options?: readonly { readonly value: string; readonly label: string }[]
  readonly required?: boolean
  readonly min?: number
  readonly max?: number
}

export interface MarketPlugin {
  id: string
  name: string
  description: string
  category: string
  version: string
  author: string
  permissions: readonly string[]
  configFields: readonly PluginConfigField[]
}

export interface AssetFormValues {
  name: string
  source: SkillItem['source']
  transport: McpServerItem['transport']
  description: string
  configText: string
  enabled: boolean
}
