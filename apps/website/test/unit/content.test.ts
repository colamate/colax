/**
 * @name content.test.ts
 * @description 官网内容单元测试：真实场景、能力、双模式、流程、FAQ 与版本号一致性。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import packageJson from '@root/package.json'
import rootPackage from '@root/../../package.json'
import {
  CAPABILITIES,
  DOWNLOAD_OPTIONS,
  FAQS,
  HERO,
  HERO_FACTS,
  SCENARIOS,
  SITE,
  STORAGE_MODES,
  STORAGE_MODE_NOTE,
  WORKFLOW,
} from '@common/config/site-content'

describe('Hola website content', () => {
  it('covers the core capabilities and desktop dual storage modes', () => {
    expect(CAPABILITIES.length).toBeGreaterThanOrEqual(6)
    expect(CAPABILITIES.map((item) => item.tag)).toEqual(
      expect.arrayContaining(['对话', '工作区', '扩展', '安全']),
    )
    expect(STORAGE_MODES.map((mode) => mode.id)).toEqual(['local', 'cloud'])
    expect(STORAGE_MODES[0]?.title).toContain('本机 SQLite')
    expect(STORAGE_MODES[1]?.title).toContain('云端 MySQL')
    expect([STORAGE_MODES[0]?.summary, ...(STORAGE_MODES[0]?.points ?? [])].join(' ')).toContain(
      '云端认证',
    )
    expect(STORAGE_MODE_NOTE).toContain('不进行自动迁移')
  })

  it('provides three user scenarios with before/now contrast and real product steps', () => {
    expect(SCENARIOS).toHaveLength(3)
    expect(SCENARIOS.map((scenario) => scenario.id)).toEqual(['debug', 'research', 'routine'])
    for (const scenario of SCENARIOS) {
      expect(scenario.prompt.length).toBeGreaterThan(8)
      expect(scenario.before.length).toBeGreaterThan(8)
      expect(scenario.now.length).toBeGreaterThan(8)
      expect(scenario.steps.length).toBeGreaterThanOrEqual(3)
      expect(scenario.outcomes.length).toBeGreaterThanOrEqual(3)
    }
    expect(HERO.title).toContain('工作台')
    expect(HERO_FACTS.length).toBe(3)
  })

  it('provides workflow, download and faq content with valid links', () => {
    expect(WORKFLOW).toHaveLength(4)
    expect(FAQS.length).toBeGreaterThanOrEqual(4)
    expect(HERO.primaryAction.href.startsWith('#')).toBe(true)
    for (const item of SITE.nav) {
      expect(item.id).not.toBe('')
    }
    for (const option of DOWNLOAD_OPTIONS) {
      expect(option.href).not.toBe('')
      if (option.external) {
        expect(() => new URL(option.href)).not.toThrow()
      }
    }
  })

  it('links GitHub repository and release downloads', () => {
    expect(SITE.hubUrl).toBe('https://hub.colamuse.com')
    expect(SITE.githubUrl).toBe('https://github.com/colamate/colax')
    expect(SITE.releasesUrl).toBe('https://github.com/colamate/colax/releases')
    expect(SITE.latestReleaseUrl).toBe('https://github.com/colamate/colax/releases/latest')
    for (const url of [SITE.githubUrl, SITE.releasesUrl, SITE.latestReleaseUrl]) {
      expect(() => new URL(url)).not.toThrow()
      expect(url.startsWith('https://')).toBe(true)
    }
    const desktop = DOWNLOAD_OPTIONS.find((item) => item.id === 'desktop')
    expect(desktop?.href).toBe(SITE.latestReleaseUrl)
    expect(desktop?.external).toBe(true)
    expect(desktop?.description).toContain('GitHub Releases')
  })

  it('keeps the website version aligned with the repository root version', () => {
    expect(packageJson.version).toBe(rootPackage.version)
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
