/**
 * @name overlay-design.test.ts
 * @description 自动化测试：所有弹框与抽屉的统一视觉配置、遮罩降级与侧栏字号层级
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { overlayDrawerConfig, overlayModalConfig } from '@widget/module/overlay/overlayConfig'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

describe('Alpha Admin 弹层与侧栏层级规范', () => {
  it('全局 ConfigProvider 统一接管所有弹框与抽屉', () => {
    const app = read('App.tsx')
    expect(app).toContain('modal={overlayModalConfig}')
    expect(app).toContain('drawer={overlayDrawerConfig}')
  })

  it('Modal 统一使用居中、16px 圆角、描边、大阴影与分区操作栏', () => {
    const modalStyles = overlayModalConfig.styles as unknown as Record<
      string,
      Record<string, unknown>
    >
    expect(overlayModalConfig.centered).toBe(true)
    expect(modalStyles.container).toMatchObject({
      borderRadius: 'var(--r-lg)',
      border: '1px solid var(--c-border)',
      boxShadow: 'var(--shadow-lg)',
      padding: 0,
      overflow: 'hidden',
    })
    expect(modalStyles.header).toMatchObject({ marginBottom: 0 })
    expect(modalStyles.body).toMatchObject({
      maxHeight: 'min(64vh, 620px)',
      overflowY: 'auto',
      fontSize: 'var(--fs-base)',
    })
    expect(modalStyles.footer).toMatchObject({
      display: 'flex',
      justifyContent: 'flex-end',
      borderTop: '1px solid var(--c-border)',
    })
    expect(modalStyles.close).toMatchObject({
      width: 'var(--icon-btn)',
      height: 'var(--icon-btn)',
      borderRadius: 'var(--r-full)',
    })
    expect(modalStyles.title).toMatchObject({
      fontSize: 'var(--fs-title)',
      fontWeight: 600,
    })
  })

  it('Drawer 统一使用浮动圆角面板、独立滚动正文与固定头部/底部', () => {
    const drawerStyles = overlayDrawerConfig.styles as unknown as Record<
      string,
      Record<string, unknown>
    >
    expect(drawerStyles.section).toMatchObject({
      borderRadius: 'var(--r-lg)',
      border: '1px solid var(--c-border)',
      boxShadow: 'var(--shadow-lg)',
      overflow: 'hidden',
    })
    expect(drawerStyles.header).toMatchObject({
      borderBottom: '1px solid var(--c-border)',
    })
    expect(drawerStyles.body).toMatchObject({
      padding: 'var(--sp-5) var(--sp-6)',
    })
    expect(drawerStyles.footer).toMatchObject({
      borderTop: '1px solid var(--c-border)',
    })
    expect(drawerStyles.close).toMatchObject({
      borderRadius: 'var(--r-full)',
    })
    const css = read('widgets/module/overlay/overlay.module.css')
    expect(css).toContain('.drawerWrapper')
    expect(css).toContain('padding: var(--sp-3)')
  })

  it('弹层遮罩使用模糊材质并支持降低透明度/增强对比度回退', () => {
    const css = read('widgets/module/overlay/overlay.module.css')
    expect(css).toContain('backdrop-filter: blur(12px) saturate(140%)')
    expect(css).toContain('prefers-reduced-transparency: reduce')
    expect(css).toContain('prefers-contrast: more')
    expect(css).toContain('backdrop-filter: none')
    expect(css).toContain('modalFooter')
  })

  it('侧栏二/三级菜单按苹果标准递减字号并保持 500 字重', () => {
    const sidebar = read('widgets/module/sidebar/managerSidebar.module.css')
    expect(sidebar).toContain('.nav :global(.ant-menu .ant-menu-submenu-title)')
    expect(sidebar).toContain('font-size: var(--fs-base)')
    expect(sidebar).toContain('font-size: var(--fs-sm)')
    expect(sidebar).toContain('font-weight: 500')
    const tsx = read('widgets/module/sidebar/managerSidebar.tsx')
    expect(tsx).not.toContain('calc(var(--ant-font-size) + 2px)')
  })
})
