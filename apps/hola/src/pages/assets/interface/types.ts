/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { McpServerItem, SkillItem } from '../../../widgets/api/interface/assets'

/** 资产页私有类型：页签、资产种别、市场插件与表单值约束。 */

export type AssetTab = 'agents' | 'skills' | 'mcps' | 'plugins'

export type AssetKind = 'skill' | 'mcp' | 'agent'

export interface MarketPlugin {
  id: string
  name: string
  description: string
  category: string
}

export interface AssetFormValues {
  name: string
  source: SkillItem['source']
  transport: McpServerItem['transport']
  description: string
  configText: string
  enabled: boolean
}
