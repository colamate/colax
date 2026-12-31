/**
 * @name labels.test.ts
 * @description Hub 中文标签、筛选条件构造与看板分组纯函数单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  ASSET_STATUS_LABELS,
  CATEGORY_LABELS,
  KIND_LABELS,
  REQUIREMENT_STATUS_LABELS,
  SURFACE_LABELS,
  assetStatusTone,
  buildAssetQuery,
  buildRequirementQuery,
  defaultAssetFilters,
  defaultRequirementFilters,
  formatCount,
  formatDateTime,
  groupRequirementsByStatus,
  isInstallableOnCloud,
  labelOf,
  requirementStatusTone,
} from '@common/config/labels'

describe('枚举标签与语气', () => {
  it('资产类型、运行端与状态均有中文标签', () => {
    expect(labelOf(KIND_LABELS, 'agent')).toBe('Agent')
    expect(labelOf(KIND_LABELS, 'mcp')).toBe('MCP')
    expect(labelOf(SURFACE_LABELS, 'desktop')).toBe('桌面本地')
    expect(labelOf(CATEGORY_LABELS, 'development')).toBe('开发')
    expect(labelOf(ASSET_STATUS_LABELS, 'pending_review')).toBe('待审核')
    expect(labelOf(REQUIREMENT_STATUS_LABELS, 'in_progress')).toBe('开发中')
    expect(labelOf(KIND_LABELS, 'unknown' as 'agent')).toBe('unknown')
  })

  it('状态映射到稳定的提示语气', () => {
    expect(assetStatusTone('published')).toBe('success')
    expect(assetStatusTone('pending_review')).toBe('warn')
    expect(assetStatusTone('rejected')).toBe('danger')
    expect(assetStatusTone('draft')).toBe('neutral')
    expect(requirementStatusTone('released')).toBe('success')
    expect(requirementStatusTone('planned')).toBe('accent')
    expect(requirementStatusTone('declined')).toBe('danger')
  })
})

describe('筛选查询构造', () => {
  it('剔除空筛选值并保留排序与分页', () => {
    expect(buildAssetQuery(defaultAssetFilters())).toEqual({ sort: 'updated', page: '1' })
    expect(
      buildAssetQuery({
        kind: 'mcp',
        category: 'integration',
        surface: 'cloud',
        sort: 'installs',
        q: '  搜索  ',
        tag: ' dev ',
        mine: true,
        page: 2,
      }),
    ).toEqual({
      kind: 'mcp',
      category: 'integration',
      surface: 'cloud',
      sort: 'installs',
      q: '搜索',
      tag: 'dev',
      mine: '1',
      page: '2',
    })
  })

  it('需求筛选仅包含非空字段', () => {
    expect(buildRequirementQuery(defaultRequirementFilters())).toEqual({ page: '1' })
    expect(
      buildRequirementQuery({
        platform: 'hola',
        status: 'open',
        priority: 'p0',
        module: 'auth',
        q: ' 登录 ',
        page: 3,
      }),
    ).toEqual({
      platform: 'hola',
      status: 'open',
      priority: 'p0',
      module: 'auth',
      q: '登录',
      page: '3',
    })
  })
})

describe('看板分组与 surface 能力', () => {
  it('按状态泳道分组并保留空泳道', () => {
    const lanes = groupRequirementsByStatus([
      { id: 'r1', status: 'open' },
      { id: 'r2', status: 'open' },
      { id: 'r3', status: 'released' },
      { id: 'r4', status: 'unknown' },
    ])
    expect(lanes.open.map((item) => item.id)).toEqual(['r1', 'r2'])
    expect(lanes.released.map((item) => item.id)).toEqual(['r3'])
    expect(lanes.planned).toEqual([])
    expect(Object.keys(lanes)).toHaveLength(6)
  })

  it('云端拒绝 desktop 与 stdio MCP，允许 streamable-http', () => {
    expect(isInstallableOnCloud('desktop')).toBe(false)
    expect(isInstallableOnCloud('cloud', { transport: 'stdio' })).toBe(false)
    expect(isInstallableOnCloud('both', { command: 'npx' })).toBe(false)
    expect(
      isInstallableOnCloud('cloud', {
        transport: 'streamable-http',
        url: 'https://mcp.example.com',
      }),
    ).toBe(true)
    expect(isInstallableOnCloud('both')).toBe(true)
  })
})

describe('格式化辅助', () => {
  it('大数字以万为单位且非法时间返回短横线', () => {
    expect(formatCount(undefined)).toBe('0')
    expect(formatCount(1234)).toBe('1234')
    expect(formatCount(12345)).toBe('1.2万')
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime('invalid')).toBe('—')
    expect(formatDateTime('2026-12-01T10:00:00.000Z')).toContain('2026')
  })
})
