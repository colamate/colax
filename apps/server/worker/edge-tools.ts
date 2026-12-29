/**
 * @name edge-tools.ts
 * @description 云端会话的工具运行时：加载 Skills/MCP、按资产版本缓存工具目录并执行工具调用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash } from 'node:crypto'

import { and, eq } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { mcpServers, skills } from '@common/database/schema.js'
import { getAssetRevision } from '@widget/openbot/assets/asset.revision.js'
import { assetRuntimeSurface } from '@widget/openbot/assets/asset.runtime.js'
import { isPrivateHost } from '@widget/openbot/assets/asset.source.js'
import {
  buildMcpRuntimeConfig,
  decryptMcpSecrets,
  readMcpManifest,
  type McpRuntimeConfig,
} from '@widget/openbot/assets/mcp.manifest.js'
import { readSkillManifest, skillInstructionsOf } from '@widget/openbot/assets/skill.manifest.js'
import { EdgeMcpConnection, EdgeMcpError, type EdgeMcpTool } from '@worker/edge-mcp.js'

export interface CloudSkill {
  readonly name: string
  readonly description: string
  readonly instructions: string
}

export interface EdgeToolSpec {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
}

export interface EdgeToolExecutionResult {
  readonly output: string
  readonly isError: boolean
}

interface InternalToolSpec {
  readonly kind: 'skill' | 'mcp'
  readonly spec: EdgeToolSpec
  readonly skillName?: string
  readonly serverName?: string
  readonly rawName?: string
  readonly runtime?: McpRuntimeConfig
}

interface CachedToolset {
  readonly expiresAt: number
  readonly toolsByServer: Record<string, EdgeMcpTool[]>
}

const TOOL_CACHE_TTL_MS = 5 * 60_000
const TOOL_CACHE_MAX = 64
const MAX_SKILL_OUTPUT_CHARS = 12_000
const toolCache = new Map<string, CachedToolset>()

function mcpToolPublicName(serverName: string, rawName: string): string {
  const base = `mcp__${serverName}__${rawName}`.replace(/[^A-Za-z0-9_-]/g, '_')
  if (base.length <= 64) return base
  const hash = createHash('sha256').update(`${serverName}:${rawName}`).digest('hex').slice(0, 8)
  return `${base.slice(0, 55)}_${hash}`
}

function trimCache(): void {
  const now = Date.now()
  for (const [key, entry] of toolCache) {
    if (entry.expiresAt <= now) toolCache.delete(key)
  }
  while (toolCache.size > TOOL_CACHE_MAX) {
    const first = toolCache.keys().next().value as string | undefined
    if (first === undefined) break
    toolCache.delete(first)
  }
}

async function discoverMcpTools(
  ownerId: string,
  revision: string,
  servers: ReadonlyArray<{ serverName: string; runtime: McpRuntimeConfig }>,
): Promise<Record<string, EdgeMcpTool[]>> {
  const key = `${ownerId}:${revision}`
  const cached = toolCache.get(key)
  if (cached !== undefined && cached.expiresAt > Date.now()) {
    return cached.toolsByServer
  }
  const toolsByServer: Record<string, EdgeMcpTool[]> = {}
  for (const server of servers) {
    const connection = new EdgeMcpConnection(server.runtime)
    try {
      await connection.connect()
      toolsByServer[server.serverName] = await connection.listTools()
    } catch {
      toolsByServer[server.serverName] = []
    } finally {
      await connection.close().catch(() => undefined)
    }
  }
  toolCache.set(key, { expiresAt: Date.now() + TOOL_CACHE_TTL_MS, toolsByServer })
  trimCache()
  return toolsByServer
}

async function loadCloudSkills(ownerId: string): Promise<CloudSkill[]> {
  const rows = await db
    .select()
    .from(skills)
    .where(and(eq(skills.ownerId, ownerId), eq(skills.enabled, true)))
  const result: CloudSkill[] = []
  for (const row of rows) {
    if (row.status !== 'installed' && row.status !== 'update_available') continue
    const manifest = readSkillManifest(row)
    const instructions =
      skillInstructionsOf({ manifest: row.manifest, config: row.config }) ||
      `使用技能「${row.name}」协助完成用户请求。`
    result.push({
      name: row.name,
      description:
        row.description.trim() !== ''
          ? row.description.trim()
          : manifest?.description !== undefined && manifest.description !== ''
            ? manifest.description
            : row.name,
      instructions,
    })
  }
  return result.toSorted((a, b) => a.name.localeCompare(b.name))
}

async function loadCloudMcpServers(
  ownerId: string,
): Promise<Array<{ serverName: string; description: string; runtime: McpRuntimeConfig }>> {
  const surface = assetRuntimeSurface()
  const rows = await db
    .select()
    .from(mcpServers)
    .where(and(eq(mcpServers.ownerId, ownerId), eq(mcpServers.enabled, true)))
  const result: Array<{ serverName: string; description: string; runtime: McpRuntimeConfig }> = []
  for (const row of rows) {
    const manifest = readMcpManifest(row)
    if (manifest === null) continue
    if (manifest.transport !== 'streamable-http') continue
    if (manifest.url === undefined || manifest.url === '') continue
    let parsed: URL
    try {
      parsed = new URL(manifest.url)
    } catch {
      continue
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue
    if (surface === 'cloud' && isPrivateHost(parsed.hostname, surface)) continue
    const secrets = decryptMcpSecrets(row.secretsCipher)
    result.push({
      serverName: manifest.serverName,
      description: manifest.description !== '' ? manifest.description : manifest.serverName,
      runtime: buildMcpRuntimeConfig(manifest, secrets),
    })
  }
  return result.toSorted((a, b) => a.serverName.localeCompare(b.serverName))
}

async function markServerStatus(
  ownerId: string,
  serverName: string,
  status: 'needs_auth' | 'failed',
  message: string,
): Promise<void> {
  await db
    .update(mcpServers)
    .set({ status, statusMessage: message.slice(0, 500) })
    .where(and(eq(mcpServers.ownerId, ownerId), eq(mcpServers.serverName, serverName)))
    .catch(() => undefined)
}

/** 云端单轮对话使用的工具运行时；一次回合内共享工具目录与 Skills 查找。 */
export class EdgeToolRuntime {
  readonly ownerId: string
  readonly revision: string
  readonly skills: readonly CloudSkill[]
  readonly specs: readonly EdgeToolSpec[]
  private readonly internal: Map<string, InternalToolSpec>
  private readonly skillsByName: Map<string, CloudSkill>

  private constructor(
    ownerId: string,
    revision: string,
    skillsList: readonly CloudSkill[],
    internal: Map<string, InternalToolSpec>,
  ) {
    this.ownerId = ownerId
    this.revision = revision
    this.skills = skillsList
    this.internal = internal
    this.skillsByName = new Map(skillsList.map((skill) => [skill.name.toLowerCase(), skill]))
    this.specs = [...internal.values()].map((entry) => entry.spec)
  }

  /**
   * 读取当前用户的启用 Skills 与 MCP 工具并构建一轮对话的工具目录。
   *
   * @param ownerId 会话归属用户
   * @returns 已绑定 owner 与资产版本的工具运行时
   */
  static async create(ownerId: string): Promise<EdgeToolRuntime> {
    const [skillList, mcpList, revision] = await Promise.all([
      loadCloudSkills(ownerId),
      loadCloudMcpServers(ownerId),
      getAssetRevision(ownerId),
    ])
    const toolsByServer = await discoverMcpTools(
      ownerId,
      revision,
      mcpList.map((server) => ({ serverName: server.serverName, runtime: server.runtime })),
    )
    const internal = new Map<string, InternalToolSpec>()
    if (skillList.length > 0) {
      internal.set('skill', {
        kind: 'skill',
        spec: {
          name: 'skill',
          description:
            'Load the full instructions for an available Hola skill by name before acting on a task that matches it.',
          parameters: {
            type: 'object',
            properties: {
              name: {
                type: 'string',
                description: 'Skill name from the available skills catalog.',
                enum: skillList.map((skill) => skill.name),
              },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
      })
    }
    for (const server of mcpList) {
      const tools = toolsByServer[server.serverName] ?? []
      for (const tool of tools) {
        let publicName = mcpToolPublicName(server.serverName, tool.name)
        if (internal.has(publicName)) {
          const hash = createHash('sha256')
            .update(`${server.serverName}:${tool.name}`)
            .digest('hex')
            .slice(0, 6)
          publicName = `${publicName.slice(0, 56)}_${hash}`
        }
        internal.set(publicName, {
          kind: 'mcp',
          spec: {
            name: publicName,
            description:
              tool.description !== undefined && tool.description !== ''
                ? `[${server.serverName}] ${tool.description}`
                : `[${server.serverName}] ${tool.name}`,
            parameters: tool.inputSchema,
          },
          serverName: server.serverName,
          rawName: tool.name,
          runtime: server.runtime,
        })
      }
    }
    return new EdgeToolRuntime(ownerId, revision, skillList, internal)
  }

  /** 按名称（大小写不敏感）查找启用的 Skill，供 `/技能名` 展开使用。 */
  findSkill(name: string): CloudSkill | undefined {
    return this.skillsByName.get(name.trim().toLowerCase())
  }

  /** 构建注入 system prompt 的技能目录与工具说明；无资产时返回空字符串。 */
  skillCatalogPrompt(): string {
    const sections: string[] = []
    if (this.skills.length > 0) {
      sections.push(
        [
          '## 可用技能（Skills）',
          '当用户请求匹配某个技能或输入 `/技能名` 时，可调用 skill 工具读取完整指令后再执行：',
          ...this.skills.map((skill) => `- ${skill.name}: ${skill.description}`),
        ].join('\n'),
      )
    }
    if (this.internal.size > 0) {
      const mcpCount = [...this.internal.values()].filter((entry) => entry.kind === 'mcp').length
      if (mcpCount > 0) {
        sections.push(
          '## 可用工具（MCP）\n你可以调用 `mcp__` 前缀的外部工具完成任务；请按工具参数的 JSON Schema 传参，失败时如实说明原因。',
        )
      }
    }
    return sections.join('\n\n')
  }

  /**
   * 执行一次工具调用（skill 或 MCP）并返回可落库文本；不向外抛业务错误。
   *
   * @param name 模型可见工具名
   * @param argumentsJson 模型返回的 JSON 参数文本
   * @param signal 会话取消信号
   * @returns 输出文本与错误标记
   */
  async execute(
    name: string,
    argumentsJson: string,
    signal?: AbortSignal,
  ): Promise<EdgeToolExecutionResult> {
    const entry = this.internal.get(name)
    if (entry === undefined) {
      return { output: `未知工具：${name}`, isError: true }
    }
    let args: Record<string, unknown>
    try {
      const parsed: unknown = argumentsJson.trim() === '' ? {} : JSON.parse(argumentsJson)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return { output: '工具参数必须是 JSON 对象', isError: true }
      }
      args = parsed as Record<string, unknown>
    } catch {
      return { output: '工具参数不是合法 JSON', isError: true }
    }
    if (entry.kind === 'skill') {
      const requested = typeof args.name === 'string' ? args.name : ''
      const skill = this.findSkill(requested)
      if (skill === undefined) {
        return { output: `技能不存在或未启用：${requested}`, isError: true }
      }
      const content = `<skill_content name="${skill.name}">\n${skill.instructions}\n</skill_content>`
      return {
        output:
          content.length <= MAX_SKILL_OUTPUT_CHARS
            ? content
            : `${content.slice(0, MAX_SKILL_OUTPUT_CHARS)}\n…[truncated]`,
        isError: false,
      }
    }
    const runtime = entry.runtime
    const serverName = entry.serverName
    const rawName = entry.rawName
    if (runtime === undefined || serverName === undefined || rawName === undefined) {
      return { output: 'MCP 工具配置不完整', isError: true }
    }
    const connection = new EdgeMcpConnection(runtime)
    try {
      await connection.connect(signal)
      const result = await connection.callTool(rawName, args, signal)
      return { output: result.text, isError: result.isError }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'MCP 工具调用失败'
      if (error instanceof EdgeMcpError) {
        await markServerStatus(
          this.ownerId,
          serverName,
          error.needsAuth ? 'needs_auth' : 'failed',
          message,
        )
      }
      return { output: `MCP 工具调用失败：${message}`, isError: true }
    } finally {
      await connection.close().catch(() => undefined)
    }
  }
}

/** 测试用：清空 MCP 工具目录缓存。 */
export function clearEdgeToolCache(): void {
  toolCache.clear()
}
