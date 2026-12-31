/**
 * @name validation.test.ts
 * @description Hub manifest 校验、版本比较、表单校验与错误码映射单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { errorMessage } from '@common/config/errors'
import {
  compareVersions,
  findPlaintextSecret,
  mapErrorCode,
  splitTags,
  validateAssetForm,
  validateComment,
  validateManifestText,
  validatePrdRef,
  validateRequirementForm,
  validateSourceUrl,
  type AssetFormValues,
} from '@widget/api/api'

const VALID_FORM: AssetFormValues = {
  kind: 'mcp',
  name: 'my-mcp-server',
  displayName: '我的 MCP',
  description: '测试描述',
  category: 'integration',
  tags: '开发, 测试',
  version: '1.2.0',
  surface: 'cloud',
  sourceUrl: 'https://github.com/example/my-mcp',
  manifestText: JSON.stringify({
    transport: 'streamable-http',
    url: 'https://mcp.example.com/mcp',
    headers: { Authorization: '${HUB_SECRET:API_TOKEN}' },
  }),
  changelog: '',
}

describe('语义化版本比较', () => {
  it('正确比较主次补丁与预发布版本', () => {
    expect(compareVersions('1.2.1', '1.2.0')).toBe(1)
    expect(compareVersions('2.0.0', '1.9.9')).toBe(1)
    expect(compareVersions('1.2.0', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.0-rc.1', '1.2.0')).toBe(-1)
    expect(compareVersions('1.2.0-rc.2', '1.2.0-rc.1')).toBe(1)
    expect(compareVersions('invalid', '1.0.0')).toBeUndefined()
  })
})

describe('明文密钥与 manifest 校验', () => {
  it('允许占位符，拒绝常见密钥前缀与敏感键名明文', () => {
    expect(findPlaintextSecret({ key: '${HUB_SECRET:KEY}' })).toBeNull()
    expect(findPlaintextSecret({ apiKey: 'sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ' })).toBe('apiKey')
    expect(findPlaintextSecret({ headers: { Authorization: 'Bearer real-token-value' } })).toBe(
      'Authorization',
    )
  })

  it('接受合法 manifest 并拒绝非法 JSON、明文密钥与危险命令', () => {
    expect(validateManifestText(VALID_FORM.manifestText).error).toBeUndefined()
    expect(validateManifestText('{bad json}').code).toBe('HUB_MANIFEST_INVALID')
    expect(validateManifestText('[]').code).toBe('HUB_MANIFEST_INVALID')
    expect(
      validateManifestText(JSON.stringify({ apiKey: 'sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ' })).code,
    ).toBe('HUB_SECRET_PLAINTEXT')
    expect(validateManifestText(JSON.stringify({ command: '/bin/sh' })).code).toBe(
      'HUB_MANIFEST_INVALID',
    )
    expect(validateManifestText(JSON.stringify({ args: ['foo; rm -rf /'] })).code).toBe(
      'HUB_MANIFEST_INVALID',
    )
  })

  it('sourceUrl 仅允许 https 公网地址', () => {
    expect(validateSourceUrl('')).toBeUndefined()
    expect(validateSourceUrl('https://github.com/colamate/colax')).toBeUndefined()
    expect(validateSourceUrl('http://github.com/colamate/colax')).toContain('https')
    expect(validateSourceUrl('https://127.0.0.1/secret')).toContain('私网')
    expect(validateSourceUrl('https://192.168.1.1/secret')).toContain('私网')
    expect(validateSourceUrl('https://user:pass@example.com')).toContain('用户名或密码')
  })
})

describe('表单校验', () => {
  it('合法表单无错误，标签正确拆分', () => {
    expect(validateAssetForm(VALID_FORM)).toEqual({})
    expect(splitTags('开发, 测试 运维')).toEqual(['开发', '测试', '运维'])
  })

  it('字段错误逐项就地返回', () => {
    const errors = validateAssetForm({
      ...VALID_FORM,
      name: 'Invalid Name',
      displayName: '',
      tags: 'a,b,c,d,e,f,g,h,i',
      version: '1.2',
      sourceUrl: 'http://example.com',
      manifestText: '{bad',
    })
    expect(errors.name).toContain('名称仅支持')
    expect(errors.displayName).toContain('1-80')
    expect(errors.tags).toContain('最多 8 个')
    expect(errors.version).toContain('语义化')
    expect(errors.sourceUrl).toContain('https')
    expect(errors.manifest).toContain('合法 JSON')
  })

  it('需求表单、评论、PRD 路径与错误码映射', () => {
    expect(
      validateRequirementForm({
        platform: 'hola',
        module: 'hola',
        title: '短',
        description: '',
        priority: 'p2',
      }),
    ).toMatchObject({ title: '标题需为 4-120 字', description: '描述需为 1-4000 字' })
    expect(validateComment(' ')).toContain('1-1000')
    expect(validateComment('合理建议')).toBeUndefined()
    expect(validatePrdRef('docs/prd/v0.73.0_Hub管理平台.md')).toBeUndefined()
    expect(validatePrdRef('../../etc/passwd')).toContain('docs/prd/')
    expect(mapErrorCode('HUB_SECRET_PLAINTEXT')).toContain('明文密钥')
    expect(mapErrorCode('HUB_UNAUTHORIZED_MANAGER')).toContain('管理员')
    expect(errorMessage('UNKNOWN', '兜底文案')).toBe('兜底文案')
  })
})
