/**
 * @name hub.validation.test.ts
 * @description Hub manifest 静态校验、语义化版本、密钥占位与私网拦截单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { AppError } from '@common/libs/app-error.js'
import {
  assertSafeHubUrl,
  assertSafeMcpCommand,
  compareSemver,
  findPlaintextSecret,
  isValidAssetName,
  sanitizeManifest,
  validateHubManifest,
} from '@widget/hub/hub.validation.js'

describe('Hub 字段与版本校验', () => {
  it('校验资产名称格式与语义化版本顺序', () => {
    expect(isValidAssetName('dev.code-agent')).toBe(true)
    expect(isValidAssetName('A')).toBe(false)
    expect(isValidAssetName('bad name')).toBe(false)
    expect(compareSemver('1.2.0', '1.1.9')).toBe(1)
    expect(compareSemver('1.2.0-rc.1', '1.2.0')).toBe(-1)
    expect(compareSemver('1.2.0', '1.2.0')).toBe(0)
    expect(() => compareSemver('v1', '1.0.0')).toThrow(AppError)
  })
})

describe('Hub 明文密钥与脱敏', () => {
  it('拒绝常见密钥前缀与敏感字段明文，允许占位符', () => {
    expect(findPlaintextSecret({ apiKey: 'sk-abcdefghijklmnopqrstuvwx' })).toBe('apiKey')
    expect(findPlaintextSecret({ env: { GITHUB_TOKEN: 'super-secret-value' } })).toBe(
      'GITHUB_TOKEN',
    )
    expect(findPlaintextSecret({ env: { KEY: '${HUB_SECRET:KEY}' } })).toBeNull()
    expect(() =>
      validateHubManifest({ headers: { Authorization: 'Bearer sk-abcdefghijklmnopqrstuvwx' } }),
    ).toThrow(/HUB_SECRET_PLAINTEXT|manifest/)
  })

  it('详情页脱敏只回传占位符', () => {
    const safe = sanitizeManifest({
      name: 'demo',
      env: { API_KEY: 'real-value', MODE: 'fast' },
    })
    expect(safe).toEqual({
      name: 'demo',
      env: { API_KEY: '${HUB_SECRET:REDACTED}', MODE: 'fast' },
    })
  })

  it('拒绝超出 256 KiB 的 manifest', () => {
    expect(() => validateHubManifest({ blob: 'x'.repeat(260 * 1024) })).toThrow(/256 KiB/)
  })
})

describe('Hub URL 与 MCP 命令安全', () => {
  it('仅允许公开 https，拒绝 http、凭据、localhost 与私网', () => {
    expect(() => assertSafeHubUrl('https://example.com/skill.md')).not.toThrow()
    for (const bad of [
      'http://example.com',
      'https://user:pass@example.com',
      'https://localhost/skill.md',
      'https://127.0.0.1/skill.md',
      'https://10.0.0.8/skill.md',
      'https://169.254.169.254/latest/meta-data',
      'https://[::1]/skill.md',
    ]) {
      expect(() => assertSafeHubUrl(bad), bad).toThrow(AppError)
    }
  })

  it('拒绝 MCP 绝对路径与 shell 元字符', () => {
    expect(() => assertSafeMcpCommand({ command: 'npx', args: ['-y', 'pkg'] })).not.toThrow()
    expect(() => assertSafeMcpCommand({ command: '/bin/sh' })).toThrow(AppError)
    expect(() => assertSafeMcpCommand({ command: 'npx', args: ['pkg; rm -rf /'] })).toThrow(
      AppError,
    )
  })
})
