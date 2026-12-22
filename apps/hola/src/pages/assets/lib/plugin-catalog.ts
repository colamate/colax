/**
 * @name plugin-catalog.ts
 * @description 内置插件市场目录：含版本、权限声明与可配置字段。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { MarketPlugin, PluginConfigValue } from '@pages/assets/interface/types'

const TEXT = 'text' as const

/** 内置插件市场目录：含版本、权限声明与可配置字段。 */
export const PLUGIN_CATALOG: readonly MarketPlugin[] = [
  {
    id: 'web-search',
    name: '网页检索',
    description: '在回答前检索公开网页，并在回复中保留引用来源。',
    category: '搜索',
    version: '1.2.0',
    author: 'Colax Labs',
    permissions: ['network'],
    configFields: [
      {
        key: 'endpoint',
        label: '检索服务地址',
        kind: TEXT,
        defaultValue: 'https://api.search.example.com/v1',
        placeholder: 'https://...',
        required: true,
      },
      {
        key: 'maxResults',
        label: '每次检索条数',
        kind: 'number',
        defaultValue: '5',
        min: 1,
        max: 20,
      },
    ],
  },
  {
    id: 'document-export',
    name: '文档导出',
    description: '把当前会话整理成 Markdown、Word 或 PDF 草稿。',
    category: '效率',
    version: '1.0.3',
    author: 'Colax Labs',
    permissions: ['workspace:write'],
    configFields: [
      {
        key: 'defaultFormat',
        label: '默认导出格式',
        kind: 'select',
        defaultValue: 'markdown',
        options: [
          { value: 'markdown', label: 'Markdown' },
          { value: 'docx', label: 'Word（docx）' },
          { value: 'pdf', label: 'PDF' },
        ],
      },
      {
        key: 'includeMetadata',
        label: '附带会话元数据',
        kind: 'boolean',
        defaultValue: true,
      },
    ],
  },
  {
    id: 'git-review',
    name: '代码评审',
    description: '读取工作区 diff，按团队规范生成评审意见。',
    category: '开发',
    version: '1.4.1',
    author: 'Colax Labs',
    permissions: ['workspace:read'],
    configFields: [
      {
        key: 'maxFiles',
        label: '单次评审文件上限',
        kind: 'number',
        defaultValue: '20',
        min: 1,
        max: 200,
      },
      {
        key: 'strict',
        label: '严格模式（阻塞问题优先）',
        kind: 'boolean',
        defaultValue: false,
      },
    ],
  },
  {
    id: 'meeting-notes',
    name: '会议纪要',
    description: '从对话或录音转写中提取结论、待办与负责人。',
    category: '办公',
    version: '0.9.0',
    author: 'Colax Labs',
    permissions: ['network', 'attachments:read'],
    configFields: [
      {
        key: 'language',
        label: '输出语言',
        kind: 'select',
        defaultValue: 'zh-CN',
        options: [
          { value: 'zh-CN', label: '简体中文' },
          { value: 'en', label: 'English' },
        ],
      },
      {
        key: 'includeActions',
        label: '提取待办与负责人',
        kind: 'boolean',
        defaultValue: true,
      },
    ],
  },
]

/** 权限标识的中文说明；未知权限原样展示，避免隐藏声明。 */
const PERMISSION_LABELS: Record<string, string> = {
  network: '网络访问',
  'workspace:read': '读取工作区',
  'workspace:write': '写入工作区',
  'attachments:read': '读取附件',
}

export function pluginPermissionLabel(permission: string): string {
  return PERMISSION_LABELS[permission] ?? permission
}

/** 按 id 查找市场插件。 */
export function findMarketPlugin(id: string): MarketPlugin | undefined {
  return PLUGIN_CATALOG.find((plugin) => plugin.id === id)
}

/** 读取插件字段默认值。 */
export function defaultPluginConfig(plugin: MarketPlugin): Record<string, PluginConfigValue> {
  const values: Record<string, PluginConfigValue> = {}
  for (const field of plugin.configFields) {
    values[field.key] = field.defaultValue
  }
  return values
}

/** 从已安装技能配置中读取插件字段值；缺失或类型不符时回退默认值。 */
export function readPluginConfig(
  plugin: MarketPlugin,
  config: Record<string, unknown> | null,
): Record<string, PluginConfigValue> {
  const values = defaultPluginConfig(plugin)
  if (config === null) return values
  for (const field of plugin.configFields) {
    const raw = config[field.key]
    if (field.kind === 'boolean') {
      if (typeof raw === 'boolean') values[field.key] = raw
      continue
    }
    if (typeof raw === 'string') values[field.key] = raw
    else if (field.kind === 'number' && typeof raw === 'number' && Number.isFinite(raw)) {
      // 只有数字字段允许从库内数字回填，文本字段的非法类型回退默认值。
      values[field.key] = String(raw)
    }
  }
  return values
}

/** 校验插件配置，返回中文错误文案；合法时返回 null。 */
export function validatePluginConfig(
  plugin: MarketPlugin,
  values: Record<string, PluginConfigValue>,
): string | null {
  for (const field of plugin.configFields) {
    const value = values[field.key] ?? field.defaultValue
    if (field.kind === 'boolean') continue
    if (typeof value !== 'string') return `${field.label}必须是文本`
    if (field.required === true && value.trim() === '') return `${field.label}不能为空`
    if (field.kind === 'number') {
      const parsed = Number(value)
      if (!Number.isFinite(parsed)) return `${field.label}必须是数字`
      if (field.min !== undefined && parsed < field.min) return `${field.label}不能小于 ${field.min}`
      if (field.max !== undefined && parsed > field.max) return `${field.label}不能大于 ${field.max}`
    }
  }
  return null
}

/** 生成落库的插件技能配置：保留 pluginId/displayName，并写入规范化后的字段值。 */
export function buildPluginSkillConfig(
  plugin: MarketPlugin,
  values: Record<string, PluginConfigValue>,
): Record<string, unknown> {
  const config: Record<string, unknown> = {
    pluginId: plugin.id,
    displayName: plugin.name,
  }
  for (const field of plugin.configFields) {
    const value = values[field.key] ?? field.defaultValue
    if (field.kind === 'number' && typeof value === 'string') {
      config[field.key] = Number(value)
    } else {
      config[field.key] = value
    }
  }
  return config
}

/** 按关键字与分类筛选市场插件（大小写不敏感）。 */
export function filterMarketPlugins(
  plugins: readonly MarketPlugin[],
  query: string,
  category = '全部',
): MarketPlugin[] {
  const term = query.trim().toLowerCase()
  return plugins.filter((plugin) => {
    if (category !== '全部' && plugin.category !== category) return false
    if (term === '') return true
    return [plugin.name, plugin.description, plugin.category, plugin.author]
      .join(' ')
      .toLowerCase()
      .includes(term)
  })
}

/** 返回市场分类列表，首项固定为「全部」。 */
export function pluginCategories(plugins: readonly MarketPlugin[]): string[] {
  return ['全部', ...new Set(plugins.map((plugin) => plugin.category))]
}
