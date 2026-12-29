/**
 * @name asset-manifests.test.ts
 * @description 自动化测试：Skill/MCP manifest 校验、密钥拆分、patch 生成与导入 URL 安全。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { validateImportUrl } from '@widget/openbot/assets/asset.source.js'
import { assetCapabilities } from '@widget/openbot/assets/asset.runtime.js'
import {
  buildMcpRuntimeConfig,
  decryptMcpSecrets,
  encryptMcpSecrets,
  normalizeMcpManifest,
  normalizeMcpTransport,
} from '@widget/openbot/assets/mcp.manifest.js'
import { buildMcpPatchYaml, mcpSecretEnvName } from '@widget/openbot/assets/mcp.patch.js'
import {
  normalizeSkillManifest,
  parseSkillMarkdown,
  skillInstructionsOf,
} from '@widget/openbot/assets/skill.manifest.js'

const SKILL_MD = `---
name: code-review
description: 按团队规范评审代码
version: 1.2.0
---

先读 diff，再给出阻塞问题。
`

describe('Skill manifest', () => {
  it('解析纯 SKILL.md 并提取指令正文', () => {
    const manifest = parseSkillMarkdown(SKILL_MD)
    expect(manifest).toMatchObject({
      name: 'code-review',
      description: '按团队规范评审代码',
      version: '1.2.0',
    })
    expect(skillInstructionsOf({ manifest, config: null })).toContain('先读 diff')
  })

  it('拒绝缺失 frontmatter、非法名称与路径穿越', () => {
    expect(() => parseSkillMarkdown('# 无 frontmatter')).toThrow('frontmatter')
    expect(() => parseSkillMarkdown('---\nname: Bad_Name\ndescription: x\n---\nbody')).toThrow(
      'kebab-case',
    )
    expect(() =>
      normalizeSkillManifest({
        name: 'safe-skill',
        description: 'x',
        content: '---\nname: safe-skill\ndescription: x\n---\nbody',
        files: [{ path: '../evil.txt', content: 'x' }],
      }),
    ).toThrow('路径不合法')
    expect(() =>
      normalizeSkillManifest({
        name: 'safe-skill',
        description: 'x',
        content: '---\nname: other\ndescription: x\n---\nbody',
      }),
    ).toThrow('不一致')
  })

  it('为缺少 frontmatter 的 manifest 自动补全并保留附属文件', () => {
    const manifest = normalizeSkillManifest({
      name: 'auto-frontmatter',
      description: '自动补全',
      version: '0.1.0',
      content: '执行步骤',
      files: [{ path: 'references/guide.md', content: '参考' }],
    })
    expect(manifest.content).toContain('name: auto-frontmatter')
    expect(manifest.files).toHaveLength(1)
  })
})

describe('MCP manifest', () => {
  it('归一化 transport 并将敏感 env/headers 拆入密文', () => {
    expect(normalizeMcpTransport('http')).toBe('streamable-http')
    expect(normalizeMcpTransport('sse')).toBe('streamable-http')
    const normalized = normalizeMcpManifest(
      {
        serverName: 'fixture',
        name: 'Fixture MCP',
        transport: 'stdio',
        command: 'node',
        args: ['server.js'],
        env: { API_TOKEN: 'secret-123', MODE: 'test' },
      },
      'local',
    )
    expect(normalized.displayName).toBe('Fixture MCP')
    expect(normalized.manifest.env).toEqual({ MODE: 'test' })
    expect(normalized.manifest.envSecretKeys).toEqual(['API_TOKEN'])
    expect(normalized.secrets.env).toEqual({ API_TOKEN: 'secret-123' })

    const cipher = encryptMcpSecrets(normalized.secrets)
    expect(cipher).not.toBeNull()
    expect(cipher).not.toContain('secret-123')
    expect(decryptMcpSecrets(cipher)).toEqual(normalized.secrets)
    const runtime = buildMcpRuntimeConfig(normalized.manifest, normalized.secrets)
    expect(runtime.env).toEqual({ MODE: 'test', API_TOKEN: 'secret-123' })
  })

  it('兼容 mcpServers 单条配置并校验字段', () => {
    const normalized = normalizeMcpManifest(
      {
        mcpServers: {
          github: {
            transport: 'http',
            url: 'https://mcp.example.com/mcp',
            headers: { Authorization: 'Bearer token-abc' },
          },
        },
      },
      'local',
    )
    expect(normalized.manifest.serverName).toBe('github')
    expect(normalized.manifest.transport).toBe('streamable-http')
    expect(normalized.manifest.headerKeys).toEqual(['Authorization'])
    expect(normalized.secrets.headers).toEqual({ Authorization: 'Bearer token-abc' })
    expect(() =>
      normalizeMcpManifest({ serverName: 'bad name', transport: 'stdio', command: 'x' }, 'local'),
    ).toThrow('serverName')
  })

  it('云端拒绝 stdio 与私网 MCP URL，本地能力矩阵包含 stdio', () => {
    expect(() =>
      normalizeMcpManifest(
        { serverName: 'local-mcp', transport: 'stdio', command: 'node' },
        'cloud',
      ),
    ).toThrow('云端不支持 stdio')
    expect(() =>
      normalizeMcpManifest(
        {
          serverName: 'private-mcp',
          transport: 'streamable-http',
          url: 'http://127.0.0.1:3000/mcp',
        },
        'cloud',
      ),
    ).toThrow('本机或内网')
    expect(assetCapabilities('cloud').transports).toEqual(['streamable-http'])
    expect(assetCapabilities('local').transports).toEqual(['stdio', 'streamable-http'])
  })
})

describe('MCP patch 生成与 URL 安全', () => {
  it('patch 不包含明文密钥，以 process.env 引用注入', () => {
    const normalized = normalizeMcpManifest(
      {
        serverName: 'fixture',
        transport: 'stdio',
        command: 'node',
        args: ['server.js'],
        env: { API_TOKEN: 'secret-123', MODE: 'test' },
      },
      'local',
    )
    const yaml = buildMcpPatchYaml([{ manifest: normalized.manifest, secrets: normalized.secrets }])
    expect(yaml).toContain('@deepseek-ai/dsh-mcp-client')
    expect(yaml).toContain('colax-mcp-fixture')
    expect(yaml).toContain('"MODE": "test"')
    expect(yaml).not.toContain('secret-123')
    expect(yaml).toContain(mcpSecretEnvName('fixture', 'env', 'API_TOKEN'))
    expect(mcpSecretEnvName('fixture', 'env', 'API_TOKEN')).toBe(
      mcpSecretEnvName('fixture', 'env', 'API_TOKEN'),
    )
  })

  it('导入 URL 拒绝非法协议、凭据与内网地址', () => {
    expect(() => validateImportUrl('file:///etc/passwd', 'local')).toThrow()
    expect(() => validateImportUrl('https://user:pass@example.com/a', 'local')).toThrow()
    expect(() => validateImportUrl('http://127.0.0.1:3000/a', 'local')).toThrow('本机或内网')
    expect(() => validateImportUrl('http://10.0.0.2/a', 'cloud')).toThrow('本机或内网')
    expect(validateImportUrl('https://example.com/skill.md', 'cloud').hostname).toBe('example.com')
  })
})
