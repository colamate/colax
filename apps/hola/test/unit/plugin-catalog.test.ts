/**
 * @name plugin-catalog.test.ts
 * @description 自动化测试：插件市场目录
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  PLUGIN_CATALOG,
  buildPluginSkillConfig,
  buildPluginSkillManifest,
  defaultPluginConfig,
  filterMarketPlugins,
  findMarketPlugin,
  pluginCategories,
  pluginPermissionLabel,
  readPluginConfig,
  readPluginConfigFromSkill,
  validatePluginConfig,
} from '@pages/assets/lib/plugin-catalog'

const webSearch = findMarketPlugin('web-search')!
const gitReview = findMarketPlugin('git-review')!

describe('插件市场目录', () => {
  it('按 id 查找、分类去重并保留全部选项', () => {
    expect(webSearch.name).toBe('网页检索')
    expect(findMarketPlugin('missing')).toBeUndefined()
    expect(pluginCategories(PLUGIN_CATALOG)).toEqual(['全部', '搜索', '效率', '开发', '办公'])
    expect(pluginPermissionLabel('network')).toBe('网络访问')
    expect(pluginPermissionLabel('custom:scope')).toBe('custom:scope')
  })

  it('按关键字与分类筛选插件', () => {
    expect(filterMarketPlugins(PLUGIN_CATALOG, 'diff').map((item) => item.id)).toEqual([
      'git-review',
    ])
    expect(filterMarketPlugins(PLUGIN_CATALOG, '', '办公').map((item) => item.id)).toEqual([
      'meeting-notes',
    ])
    expect(filterMarketPlugins(PLUGIN_CATALOG, '不存在', '全部')).toEqual([])
  })

  it('读取配置回退默认值并兼容数字转文本', () => {
    expect(defaultPluginConfig(webSearch)).toEqual({
      endpoint: 'https://api.search.example.com/v1',
      maxResults: '5',
    })
    expect(readPluginConfig(webSearch, { endpoint: 'https://x.test', maxResults: 8 })).toEqual({
      endpoint: 'https://x.test',
      maxResults: '8',
    })
    expect(readPluginConfig(webSearch, { endpoint: 123, maxResults: true })).toEqual({
      endpoint: 'https://api.search.example.com/v1',
      maxResults: '5',
    })
  })

  it('校验必填、数字范围并生成落库配置', () => {
    expect(validatePluginConfig(webSearch, { endpoint: '', maxResults: '5' })).toBe(
      '检索服务地址不能为空',
    )
    expect(validatePluginConfig(webSearch, { endpoint: 'https://x', maxResults: 'abc' })).toBe(
      '每次检索条数必须是数字',
    )
    expect(validatePluginConfig(webSearch, { endpoint: 'https://x', maxResults: '99' })).toBe(
      '每次检索条数不能大于 20',
    )
    expect(validatePluginConfig(webSearch, { endpoint: 'https://x', maxResults: '8' })).toBeNull()

    expect(buildPluginSkillConfig(webSearch, { endpoint: 'https://x', maxResults: '8' })).toEqual({
      pluginId: 'web-search',
      displayName: '网页检索',
      endpoint: 'https://x',
      maxResults: 8,
    })
    expect(buildPluginSkillConfig(gitReview, { maxFiles: '10', strict: true })).toEqual({
      pluginId: 'git-review',
      displayName: '代码评审',
      maxFiles: 10,
      strict: true,
    })
  })

  it('生成真实 Skill manifest 并可从已安装 Skill 回填配置', () => {
    const manifest = buildPluginSkillManifest(webSearch, {
      endpoint: 'https://search.example.test/v1',
      maxResults: '8',
    })
    expect(manifest).toMatchObject({
      format: 'hola-skill/v1',
      name: 'plugin-web-search',
      version: '1.2.0',
    })
    expect(String(manifest.content)).toContain('name: plugin-web-search')
    expect(String(manifest.content)).toContain('endpoint: https://search.example.test/v1')
    expect(manifest.metadata).toMatchObject({
      pluginId: 'web-search',
      pluginConfig: { endpoint: 'https://search.example.test/v1', maxResults: 8 },
    })

    const skill = {
      id: 'skill-1',
      name: 'plugin-web-search',
      source: 'local' as const,
      config: null,
      enabled: true,
      description: '网页检索',
      version: '1.2.0',
      sourceUrl: null,
      checksum: null,
      manifest: manifest as never,
      status: 'installed' as const,
      statusMessage: null,
      runtimeCapabilities: ['instructions'],
      installedAt: null,
      syncedAt: null,
      updatedAt: '',
    }
    expect(readPluginConfigFromSkill(webSearch, skill)).toEqual({
      endpoint: 'https://search.example.test/v1',
      maxResults: '8',
    })
  })
})
