/**
 * @name navigation.test.ts
 * @description 自动化测试：Alpha Admin 一级与 Hola 二级/三级菜单
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_HOLA_PAGE,
  HOLA_MENU,
  PRIMARY_NAV,
  holaPageMeta,
  parseCollapsedHolaGroups,
  primaryPageMeta,
  toggleCollapsedHolaGroup,
} from '@common/config/navigation'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = join(HERE, '../../src')

describe('Alpha Admin 导航结构', () => {
  it('一级菜单固定为 首页、Hola、权限管理', () => {
    expect(PRIMARY_NAV.map((item) => item.label)).toEqual(['首页', 'Hola', '权限管理'])
  })

  it('Hola 二级/三级菜单包含会话管理、运营商管理与用户管理', () => {
    expect(HOLA_MENU.map((group) => group.label)).toEqual(['会话管理', '运营商管理', '用户管理'])
    expect(HOLA_MENU.map((group) => group.children.map((leaf) => leaf.label))).toEqual([
      ['会话看板', '会话日志'],
      ['运营商看板', '运营商'],
      ['用户查询'],
    ])
    expect(DEFAULT_HOLA_PAGE).toBe('session-dashboard')
    expect(holaPageMeta('operator-dashboard').title).toBe('运营商看板')
    expect(primaryPageMeta('home', 'session-logs').title).toBe('首页')
    expect(primaryPageMeta('permissions', 'session-logs').title).toBe('权限管理')
  })

  it('品牌改名为 Alpha Admin，顶栏使用一级菜单并保留 Hola 侧栏', () => {
    const brand = readFileSync(join(SRC, 'widgets/module/brand/brand.tsx'), 'utf8')
    const app = readFileSync(join(SRC, 'App.tsx'), 'utf8')
    const html = readFileSync(join(SRC, 'index.html'), 'utf8')
    const nav = readFileSync(join(SRC, 'widgets/module/nav/holaNav.tsx'), 'utf8')
    expect(brand).toContain('Alpha Admin')
    expect(html).toContain('<title>Alpha Admin</title>')
    expect(app).toContain('PRIMARY_NAV.map')
    expect(app).toContain('data-testid={`primary-nav-${item.key}`}')
    expect(app).toContain('HolaNav')
    expect(nav).toContain('HOLA_MENU.map')
    expect(nav).toContain('data-testid={`hola-nav-${leaf.key}`}')
  })

  it('Hola 二级菜单分组可折叠并持久化，非法数据安全回退', () => {
    expect(parseCollapsedHolaGroups(null)).toEqual([])
    expect(parseCollapsedHolaGroups('not-json')).toEqual([])
    expect(parseCollapsedHolaGroups('["sessions","bad","operators"]')).toEqual([
      'sessions',
      'operators',
    ])
    expect(toggleCollapsedHolaGroup([], 'sessions')).toEqual(['sessions'])
    expect(toggleCollapsedHolaGroup(['sessions', 'operators'], 'sessions')).toEqual(['operators'])

    const nav = readFileSync(join(SRC, 'widgets/module/nav/holaNav.tsx'), 'utf8')
    const css = readFileSync(join(SRC, 'widgets/module/nav/holaNav.module.css'), 'utf8')
    expect(nav).toContain('parseCollapsedHolaGroups')
    expect(nav).toContain('toggleCollapsedHolaGroup')
    expect(nav).toContain('aria-expanded={!isCollapsed}')
    expect(nav).toContain('chevronCollapsed')
    expect(nav).toContain('data-testid={`hola-group-toggle-${group.key}`}')
    expect(css).toContain('.chevronCollapsed')
  })
})
