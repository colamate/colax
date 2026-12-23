/**
 * @name routes.test.ts
 * @description 自动化测试：Alpha Admin 路由路径、查询串默认值与 URL 同步
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { parseSidebarCollapsed } from '@common/config/navigation'
import {
  canonicalRedirect,
  holaPageHref,
  matchManagerRoute,
  parsePermissionsTab,
  permissionsHref,
  ROUTE_PATHS,
} from '@common/config/routes'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = join(HERE, '../../src')

describe('Alpha Admin 路由与 URL 同步', () => {
  it('一级/二级页面拥有唯一 path 与默认 query', () => {
    expect(matchManagerRoute('/home')).toEqual({ primary: 'home', holaPage: 'session-dashboard' })
    expect(matchManagerRoute('/permissions')).toEqual({
      primary: 'permissions',
      holaPage: 'session-dashboard',
    })
    expect(matchManagerRoute('/hola/sessions/logs')).toEqual({
      primary: 'hola',
      holaPage: 'session-logs',
    })
    expect(holaPageHref('session-dashboard')).toBe('/hola/sessions/dashboard?granularity=day')
    expect(holaPageHref('session-logs')).toBe('/hola/sessions/logs?searchField=all')
    expect(holaPageHref('operator-dashboard')).toBe('/hola/operators/dashboard?granularity=day')
    expect(holaPageHref('operators')).toBe('/hola/operators?status=all')
    expect(holaPageHref('user-query')).toBe('/hola/users?status=all')
    expect(permissionsHref('audit')).toBe('/permissions?tab=audit')
    expect(parsePermissionsTab('managers')).toBe('managers')
    expect(parsePermissionsTab('unknown')).toBe('roles')
  })

  it('首次进入与未知路径会补全为规范 path/query', () => {
    expect(canonicalRedirect('/', '')).toBe('/home')
    expect(canonicalRedirect('/not-exist', '')).toBe('/home')
    expect(canonicalRedirect('/hola', '')).toBe('/hola/sessions/dashboard?granularity=day')
    expect(canonicalRedirect('/hola/sessions/dashboard', '')).toBe(
      '/hola/sessions/dashboard?granularity=day',
    )
    expect(canonicalRedirect('/hola/sessions/dashboard', '?granularity=month')).toBeNull()
    expect(canonicalRedirect('/permissions', '')).toBe('/permissions?tab=roles')
    expect(canonicalRedirect('/permissions', '?tab=audit')).toBeNull()
  })

  it('侧栏折叠偏好仅显式 true 生效', () => {
    expect(parseSidebarCollapsed('true')).toBe(true)
    expect(parseSidebarCollapsed('1')).toBe(true)
    expect(parseSidebarCollapsed(null)).toBe(false)
    expect(parseSidebarCollapsed('false')).toBe(false)
  })

  it('页面切换与筛选条件通过地址栏路由同步', () => {
    const app = readFileSync(join(SRC, 'App.tsx'), 'utf8')
    expect(app).toContain('useManagerLocation')
    expect(app).toContain('canonicalRedirect')
    expect(app).toContain('holaPageHref')
    expect(app).toContain('permissionsHref')
    expect(app).toContain('ManagerSidebar')
    expect(app).toContain('sidebarCollapsed')
    for (const file of [
      'pages/hola/sessions/SessionDashboard.tsx',
      'pages/hola/operators/OperatorDashboard.tsx',
      'pages/hola/sessions/SessionLogs.tsx',
      'pages/hola/operators/OperatorsPanel.tsx',
      'pages/users/users.tsx',
      'pages/audit/audit.tsx',
      'pages/permissions/components/ManagersPanel.tsx',
      'pages/permissions/components/RolesPanel.tsx',
    ]) {
      expect(readFileSync(join(SRC, file), 'utf8'), file).toContain('updateQuery')
    }
    expect(ROUTE_PATHS.home).toBe('/home')
  })
})
