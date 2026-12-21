/**
 * @name model-panel-layout.test.ts
 * @description 自动化测试：模型管理列表布局
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * 模型管理列表布局回归（v0.20.6）：分组内的模型必须是「名称 + 开关 / 属性 + 配置入口」
 * 两行结构，且不再输出收起占位文案与自动探测的成功摘要。
 *
 * 用例读取组件源码而不是渲染，原因是该缺陷完全由布局与文案构成，
 * 与 `ui-tokens.test.ts` 的约定一致；修复前必然失败，修复后通过。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const SETTINGS = join(HERE, '../../src/pages/sessions/components/settings')

const source = readFileSync(join(SETTINGS, 'ModelPanel.tsx'), 'utf8')
const css = readFileSync(join(SETTINGS, 'ModelPanel.module.css'), 'utf8')

describe('模型管理列表布局', () => {
  it('不再展示收起占位文案与探测成功摘要', () => {
    expect(source).not.toContain('已收起，展开后管理该供应商的模型')
    // 探测只用于补全目录，成功结果不再占用行内空间；失败提示保留。
    expect(source).not.toContain('describeDetectResult')
    expect(source).toContain('styles.probeError')
  })

  it('模型行拆成上下两行', () => {
    expect(css).toMatch(/\.tableRow\s*\{[^}]*flex-direction:\s*column/s)
    expect(source).toContain('styles.modelHead')
    expect(source).toContain('styles.modelFoot')
  })

  it('首行右侧并排默认开关与启用开关', () => {
    // 两个 Switch 都以行尾的 toggle 组合出现，默认不再是「设为默认」按钮。
    expect(source.match(/<Switch/g)).toHaveLength(2)
    expect(source).toContain('>默认</span>')
    expect(source).toContain('>启用</span>')
    expect(source).not.toContain('设为默认</Button>')
    expect(css).toMatch(/\.modelControls\s*\{[^}]*flex-shrink:\s*0/s)
  })

  it('次行属性在左、配置入口在右', () => {
    const foot =
      /<div className=\{styles\.modelFoot\}>([\s\S]*?)<\/div>\s*<\/div>\s*\)\s*\}\)/.exec(source)
    expect(foot).not.toBeNull()
    const [, body = ''] = foot ?? []
    expect(body.indexOf('styles.modelMeta')).toBeGreaterThan(-1)
    expect(body.indexOf('styles.configAction')).toBeGreaterThan(body.indexOf('styles.modelMeta'))
    expect(source).toMatch(/配置\s*<\/Button>/)
  })
})
