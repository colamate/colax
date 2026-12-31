/**
 * @name hub-seed.ts
 * @description 幂等写入官方认证 Hub 资产，为四场景模版提供可安装的真实供给。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash, randomUUID } from 'node:crypto'

import { eq } from 'drizzle-orm'

import { db, isSqliteStorage, sqliteRun } from '@common/database/client.js'
import { hubAssets, hubAssetVersions, users } from '@common/database/schema.js'

const OFFICIAL_USER_ID = '00000000-0000-4000-8000-000000000001'
const OFFICIAL_EMAIL = 'official@colamuse.com'

interface OfficialAsset {
  kind: 'agent' | 'skill' | 'mcp'
  name: string
  displayName: string
  description: string
  category: string
  tags: string[]
  surface: 'cloud' | 'desktop' | 'both'
  capabilities: string[]
  manifest: Record<string, unknown>
}

const OFFICIAL_ASSETS: readonly OfficialAsset[] = [
  {
    kind: 'skill',
    name: 'dev-diagnosis',
    displayName: '开发排障',
    description: '复现问题、缩小范围、定位根因并给出补丁与验证命令',
    category: 'development',
    tags: ['dev', 'debug'],
    surface: 'both',
    capabilities: ['diagnosis', 'code'],
    manifest: {
      name: 'dev-diagnosis',
      description: '复现问题、缩小范围、定位根因并给出补丁与验证命令',
      version: '1.0.0',
      content:
        '---\nname: dev-diagnosis\ndescription: 复现问题、缩小范围、定位根因并给出补丁与验证命令\n---\n\n先复现并收集日志，再定位根因，最后给出最小补丁与可复现的验证命令。',
    },
  },
  {
    kind: 'skill',
    name: 'routine-automation',
    displayName: '例程自动化',
    description: '把重复例程固化为幂等、可回滚的脚本与自动化任务',
    category: 'development',
    tags: ['dev', 'automation'],
    surface: 'both',
    capabilities: ['automation', 'shell'],
    manifest: {
      name: 'routine-automation',
      description: '把重复例程固化为幂等、可回滚的脚本与自动化任务',
      version: '1.0.0',
      content:
        '---\nname: routine-automation\ndescription: 把重复例程固化为幂等、可回滚的脚本与自动化任务\n---\n\n输出脚本前先确认输入参数、幂等键与回滚步骤，并附带本地验证方式。',
    },
  },
  {
    kind: 'skill',
    name: 'research-brief',
    displayName: '资料研究',
    description: '围绕主题交叉核对来源，输出结论、证据与分歧点',
    category: 'office',
    tags: ['research', 'writing'],
    surface: 'both',
    capabilities: ['research', 'summary'],
    manifest: {
      name: 'research-brief',
      description: '围绕主题交叉核对来源，输出结论、证据与分歧点',
      version: '1.0.0',
      content:
        '---\nname: research-brief\ndescription: 围绕主题交叉核对来源，输出结论、证据与分歧点\n---\n\n先列出关键结论，再标注证据来源与可信度，最后给出未决分歧与下一步行动。',
    },
  },
  {
    kind: 'skill',
    name: 'study-planner',
    displayName: '学习计划',
    description: '按目标与周期拆解学习路径、练习与复习节点',
    category: 'study',
    tags: ['study', 'planning'],
    surface: 'both',
    capabilities: ['planning', 'learning'],
    manifest: {
      name: 'study-planner',
      description: '按目标与周期拆解学习路径、练习与复习节点',
      version: '1.0.0',
      content:
        '---\nname: study-planner\ndescription: 按目标与周期拆解学习路径、练习与复习节点\n---\n\n按周拆解目标、练习与检验方式，并记录掌握度以便动态调整。',
    },
  },
  {
    kind: 'skill',
    name: 'creative-story',
    displayName: '娱乐创作',
    description: '构思故事设定、角色与分镜并保持风格一致',
    category: 'entertainment',
    tags: ['creative', 'story'],
    surface: 'both',
    capabilities: ['creative'],
    manifest: {
      name: 'creative-story',
      description: '构思故事设定、角色与分镜并保持风格一致',
      version: '1.0.0',
      content:
        '---\nname: creative-story\ndescription: 构思故事设定、角色与分镜并保持风格一致\n---\n\n先明确风格与基调，再给出设定、分镜与可继续扩展的下一步建议。',
    },
  },
  {
    kind: 'agent',
    name: 'code-review-agent',
    displayName: '代码评审 Agent',
    description: '聚焦正确性、安全性与可维护性的结构化代码评审角色',
    category: 'development',
    tags: ['review', 'quality'],
    surface: 'both',
    capabilities: ['review', 'code'],
    manifest: {
      systemPrompt: '你是一名严谨的代码评审者，按正确性、安全性、可维护性分层给出可执行建议。',
      tools: ['read', 'grep'],
    },
  },
  {
    kind: 'mcp',
    name: 'context7-docs',
    displayName: 'Context7 文档检索',
    description: '通过 Streamable HTTP 查询最新技术文档',
    category: 'data',
    tags: ['docs', 'mcp'],
    surface: 'cloud',
    capabilities: ['mcp', 'docs'],
    manifest: {
      transport: 'streamable-http',
      url: 'https://mcp.context7.com/mcp',
    },
  },
]

/** 写入官方系统账号与官方认证资产；已存在时跳过，保证幂等。 */
export async function seedOfficialHubAssets(): Promise<number> {
  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, OFFICIAL_USER_ID))
    .limit(1)
  if (existingUser === undefined) {
    if (isSqliteStorage) {
      sqliteRun(
        `INSERT OR IGNORE INTO core_users (id, email, password_hash, display_name, email_verified_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, unixepoch() * 1000, unixepoch() * 1000)`,
        [OFFICIAL_USER_ID, OFFICIAL_EMAIL, '', 'Hola Official'],
      )
    } else {
      await db
        .insert(users)
        .values({
          id: OFFICIAL_USER_ID,
          email: OFFICIAL_EMAIL,
          // 官方系统账号无密码，禁止密码登录；仅作为官方认证资产的作者归属。
          passwordHash: '',
          displayName: 'Hola Official',
          emailVerifiedAt: new Date(),
        })
        .onDuplicateKeyUpdate({ set: { displayName: 'Hola Official' } })
    }
  }

  let inserted = 0
  for (const item of OFFICIAL_ASSETS) {
    const [existing] = await db
      .select({ id: hubAssets.id })
      .from(hubAssets)
      .where(eq(hubAssets.name, item.name))
      .limit(1)
    if (existing !== undefined) continue
    const checksum = createHash('sha256').update(JSON.stringify(item.manifest)).digest('hex')
    const assetId = randomUUID()
    const versionId = randomUUID()
    const now = new Date()
    if (isSqliteStorage) {
      sqliteRun(
        `INSERT OR IGNORE INTO hub_assets
         (id, kind, name, display_name, description, category, tags, version, manifest, checksum,
          capabilities, surface, verification_level, status, install_count, published_at,
          author_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          assetId,
          item.kind,
          item.name,
          item.displayName,
          item.description,
          item.category,
          JSON.stringify(item.tags),
          '1.0.0',
          JSON.stringify(item.manifest),
          checksum,
          JSON.stringify(item.capabilities),
          item.surface,
          'official',
          'published',
          0,
          now.getTime(),
          OFFICIAL_USER_ID,
          now.getTime(),
          now.getTime(),
        ],
      )
      sqliteRun(
        `INSERT OR IGNORE INTO hub_asset_versions
         (id, asset_id, version, manifest, checksum, changelog, published_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          versionId,
          assetId,
          '1.0.0',
          JSON.stringify(item.manifest),
          checksum,
          '官方首发版本',
          now.getTime(),
          now.getTime(),
        ],
      )
    } else {
      await db.transaction(async (tx) => {
        await tx.insert(hubAssets).values({
          id: assetId,
          kind: item.kind,
          name: item.name,
          displayName: item.displayName,
          description: item.description,
          category: item.category,
          tags: item.tags,
          version: '1.0.0',
          manifest: item.manifest,
          checksum,
          capabilities: item.capabilities,
          surface: item.surface,
          verificationLevel: 'official',
          status: 'published',
          installCount: 0,
          publishedAt: now,
          authorId: OFFICIAL_USER_ID,
        })
        await tx.insert(hubAssetVersions).values({
          id: versionId,
          assetId,
          version: '1.0.0',
          manifest: item.manifest,
          checksum,
          changelog: '官方首发版本',
          publishedAt: now,
        })
      })
    }
    inserted += 1
  }
  return inserted
}
