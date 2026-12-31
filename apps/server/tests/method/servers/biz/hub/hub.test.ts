/**
 * @name hub.test.ts
 * @description Hub 平台 API 自动化：发布审核、密钥脱敏、一键安装、需求池、场景模版与权限隔离。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { auditLogs } from '@common/database/schema.js'
import { env } from '@common/libs/env.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'
import { registerVerifiedUser } from '@support/register.js'

const PREFIX = `hub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const USER_EMAIL = `${PREFIX}-a@colax.hub.test`
const OTHER_EMAIL = `${PREFIX}-b@colax.hub.test`

let app: FastifyInstance
let adminToken: string
let authorToken: string
let otherToken: string
let authorId: string
let otherId: string
let assetId: string
let installationId: string
let requirementId: string
let templateId: string
const createdUserIds: string[] = []
const cleanTargets: string[] = []

function bearer(token: string) {
  return { authorization: `Bearer ${token}` }
}

function assetPayload(name: string, overrides: Record<string, unknown> = {}) {
  return {
    kind: 'skill',
    name,
    displayName: `Hub ${name}`,
    description: '用于自动化测试的官方验证技能',
    category: 'development',
    tags: ['test'],
    version: '1.0.0',
    surface: 'both',
    manifest: {
      name,
      description: 'test skill',
      instructions: 'echo ok',
      env: { KEY: '${HUB_SECRET:KEY}' },
    },
    ...overrides,
  }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const login = await app.inject({
    method: 'POST',
    url: '/manager/auth/login',
    payload: { email: env.SEED_MANAGER_EMAIL, password: env.SEED_MANAGER_PASSWORD },
  })
  expect(login.statusCode).toBe(200)
  adminToken = login.json().tokens.accessToken

  const author = await registerVerifiedUser(app, USER_EMAIL, 'password-123', 'Hub Author')
  authorId = author.id
  authorToken = author.accessToken
  createdUserIds.push(authorId)
  const other = await registerVerifiedUser(app, OTHER_EMAIL, 'password-123', 'Hub Other')
  otherId = other.id
  otherToken = other.accessToken
  createdUserIds.push(otherId)
})

afterAll(async () => {
  if (createdUserIds.length > 0) {
    const { users, userRoles } = await import('@common/database/schema.js')
    await db.delete(userRoles).where(inArray(userRoles.userId, createdUserIds))
    await db.delete(users).where(inArray(users.id, createdUserIds))
  }
  if (cleanTargets.length > 0) {
    await db.delete(auditLogs).where(inArray(auditLogs.targetId, cleanTargets))
  }
  await closeTestDatabase()
})

describe('Hub 发布、校验与官方验证', () => {
  it('拒绝明文密钥、私网 URL、非法名称与重复命名', async () => {
    const badSecret = await app.inject({
      method: 'POST',
      url: '/hub/assets',
      headers: bearer(authorToken),
      payload: assetPayload(`${PREFIX}-secret`, {
        manifest: { apiKey: 'sk-abcdefghijklmnopqrstuvwx' },
      }),
    })
    expect(badSecret.statusCode).toBe(400)
    expect(badSecret.json().error.code).toBe('HUB_SECRET_PLAINTEXT')

    const badUrl = await app.inject({
      method: 'POST',
      url: '/hub/assets',
      headers: bearer(authorToken),
      payload: assetPayload(`${PREFIX}-url`, { sourceUrl: 'https://127.0.0.1/skill.md' }),
    })
    expect(badUrl.statusCode).toBe(400)
    expect(badUrl.json().error.code).toBe('HUB_URL_FORBIDDEN')

    const badName = await app.inject({
      method: 'POST',
      url: '/hub/assets',
      headers: bearer(authorToken),
      payload: assetPayload('Bad Name'),
    })
    expect(badName.statusCode).toBe(400)
    expect(badName.json().error.code).toBe('VALIDATION_ERROR')
  })

  it('草稿他人不可见，发布→提交→审核→公开目录闭环且密钥脱敏', async () => {
    const name = `${PREFIX.replaceAll('-', '_')}_skill`
    const created = await app.inject({
      method: 'POST',
      url: '/hub/assets',
      headers: bearer(authorToken),
      payload: assetPayload(name),
    })
    expect(created.statusCode).toBe(201)
    assetId = created.json().asset.id
    cleanTargets.push(assetId)
    expect(created.json().asset.status).toBe('draft')

    const anonymousList = await app.inject({ method: 'GET', url: '/hub/assets' })
    expect(anonymousList.statusCode).toBe(200)
    expect(anonymousList.json().items.some((item: { id: string }) => item.id === assetId)).toBe(
      false,
    )

    const otherDetail = await app.inject({
      method: 'GET',
      url: `/hub/assets/${assetId}`,
      headers: bearer(otherToken),
    })
    expect(otherDetail.statusCode).toBe(404)
    expect(otherDetail.json().error.code).toBe('HUB_ASSET_NOT_FOUND')

    const duplicate = await app.inject({
      method: 'POST',
      url: '/hub/assets',
      headers: bearer(authorToken),
      payload: assetPayload(name),
    })
    expect(duplicate.statusCode).toBe(409)
    expect(duplicate.json().error.code).toBe('HUB_ASSET_NAME_TAKEN')

    const submitted = await app.inject({
      method: 'POST',
      url: `/hub/assets/${assetId}/submit`,
      headers: bearer(authorToken),
    })
    expect(submitted.statusCode).toBe(200)
    expect(submitted.json().asset.status).toBe('pending_review')

    const userReview = await app.inject({
      method: 'POST',
      url: `/hub/admin/reviews/${assetId}`,
      headers: bearer(authorToken),
      payload: { decision: 'approve' },
    })
    expect(userReview.statusCode).toBe(401)

    const rejected = await app.inject({
      method: 'POST',
      url: `/hub/admin/reviews/${assetId}`,
      headers: bearer(adminToken),
      payload: { decision: 'reject' },
    })
    expect(rejected.statusCode).toBe(400)
    expect(rejected.json().error.code).toBe('HUB_REVIEW_COMMENT_REQUIRED')

    const approved = await app.inject({
      method: 'POST',
      url: `/hub/admin/reviews/${assetId}`,
      headers: bearer(adminToken),
      payload: { decision: 'approve', comment: '自动化校验通过', verificationLevel: 'official' },
    })
    expect(approved.statusCode).toBe(200)
    expect(approved.json().asset.status).toBe('published')
    expect(approved.json().asset.verificationLevel).toBe('official')

    const publicDetail = await app.inject({ method: 'GET', url: `/hub/assets/${assetId}` })
    expect(publicDetail.statusCode).toBe(200)
    expect(publicDetail.json().manifest.env.KEY).toBe('${HUB_SECRET:KEY}')

    const reviewList = await app.inject({
      method: 'GET',
      url: '/hub/admin/reviews?status=published',
      headers: bearer(adminToken),
    })
    expect(reviewList.statusCode).toBe(200)
    expect(reviewList.json().items.some((item: { id: string }) => item.id === assetId)).toBe(true)
  })
})

describe('Hub 一键安装、升级与卸载', () => {
  it('复用个人资产管线、重复安装幂等、卸载不回退累计安装量', async () => {
    const installed = await app.inject({
      method: 'POST',
      url: `/hub/assets/${assetId}/install`,
      headers: bearer(authorToken),
      payload: {},
    })
    expect(installed.statusCode).toBe(200)
    expect(installed.json().created).toBe(true)
    installationId = installed.json().installation.id
    expect(installed.json().installation.targetKind).toBe('skill')

    const again = await app.inject({
      method: 'POST',
      url: `/hub/assets/${assetId}/install`,
      headers: bearer(authorToken),
      payload: {},
    })
    expect(again.statusCode).toBe(200)
    expect(again.json().created).toBe(false)
    expect(again.json().installation.id).toBe(installationId)

    const list = await app.inject({
      method: 'GET',
      url: '/hub/installations',
      headers: bearer(authorToken),
    })
    expect(list.json().items).toHaveLength(1)
    expect(list.json().items[0].installedVersion).toBe('1.0.0')

    const otherInstall = await app.inject({
      method: 'POST',
      url: `/hub/installations/${installationId}`,
      headers: bearer(otherToken),
      payload: { strategy: 'overwrite' },
    })
    expect(otherInstall.statusCode).toBe(404)

    const upToDate = await app.inject({
      method: 'POST',
      url: `/hub/installations/${installationId}`,
      headers: bearer(authorToken),
      payload: { strategy: 'keep_local' },
    })
    expect(upToDate.statusCode).toBe(200)
    expect(upToDate.json().updated).toBe(false)

    const uninstall = await app.inject({
      method: 'DELETE',
      url: `/hub/installations/${installationId}`,
      headers: bearer(authorToken),
    })
    expect(uninstall.statusCode).toBe(204)
    const detail = await app.inject({ method: 'GET', url: `/hub/assets/${assetId}` })
    expect(detail.json().installCount).toBe(1)
  })
})

describe('Hub 需求池与场景模版', () => {
  it('需求提交、幂等投票、评论与管理员分诊状态机闭环', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/hub/requirements',
      headers: bearer(authorToken),
      payload: {
        platform: 'hub',
        module: 'hub',
        title: '增加官方精选模版排序',
        description: '希望按场景与安装量排序官方模版',
        priority: 'p1',
      },
    })
    expect(created.statusCode).toBe(201)
    requirementId = created.json().requirement.id
    cleanTargets.push(requirementId)

    const vote1 = await app.inject({
      method: 'POST',
      url: `/hub/requirements/${requirementId}/vote`,
      headers: bearer(otherToken),
    })
    expect(vote1.json()).toEqual({ voted: true, voteCount: 1 })
    const vote2 = await app.inject({
      method: 'POST',
      url: `/hub/requirements/${requirementId}/vote`,
      headers: bearer(otherToken),
    })
    expect(vote2.json()).toEqual({ voted: false, voteCount: 0 })

    const comment = await app.inject({
      method: 'POST',
      url: `/hub/requirements/${requirementId}/comments`,
      headers: bearer(authorToken),
      payload: { body: '已补充使用场景说明' },
    })
    expect(comment.statusCode).toBe(201)

    const badDecline = await app.inject({
      method: 'PATCH',
      url: `/hub/admin/requirements/${requirementId}`,
      headers: bearer(adminToken),
      payload: { status: 'declined' },
    })
    expect(badDecline.statusCode).toBe(400)
    expect(badDecline.json().error.code).toBe('HUB_REQUIREMENT_REASON_REQUIRED')

    const triaged = await app.inject({
      method: 'PATCH',
      url: `/hub/admin/requirements/${requirementId}`,
      headers: bearer(adminToken),
      payload: { status: 'triaged', prdRef: 'docs/prd/v0.73.0_Hub管理平台.md' },
    })
    expect(triaged.statusCode).toBe(200)
    expect(triaged.json().requirement.status).toBe('triaged')
    const detail = await app.inject({ method: 'GET', url: `/hub/requirements/${requirementId}` })
    expect(detail.json().comments.length).toBe(1)
  })

  it('内置四场景模版可用，自定义模版可创建并从模版一键起会话', async () => {
    const builtin = await app.inject({
      method: 'GET',
      url: '/hub/templates',
      headers: bearer(authorToken),
    })
    expect(builtin.statusCode).toBe(200)
    const scenes = new Set(builtin.json().items.map((item: { scene: string }) => item.scene))
    expect(scenes).toEqual(new Set(['dev', 'work', 'study', 'fun']))

    const custom = await app.inject({
      method: 'POST',
      url: '/hub/templates',
      headers: bearer(authorToken),
      payload: {
        scene: 'work',
        name: '会议纪要模版',
        prompt: '整理 {{主题}} 的会议纪要',
        variables: ['主题'],
        permissionPreset: 'read-only',
      },
    })
    expect(custom.statusCode).toBe(201)
    templateId = custom.json().template.id
    cleanTargets.push(templateId)

    const start = await app.inject({
      method: 'POST',
      url: `/hub/templates/${templateId}/start`,
      headers: bearer(authorToken),
      payload: { variables: { 主题: 'v0.73 评审' } },
    })
    expect(start.statusCode).toBe(200)
    expect(start.json().prompt).toBe('整理 v0.73 评审 的会议纪要')
    expect(start.json().session.id).toBeTruthy()
    cleanTargets.push(start.json().session.id)
  })

  it('内置官方模版一键起会话会装配已发布官方资产', async () => {
    const builtin = await app.inject({
      method: 'GET',
      url: '/hub/templates?scene=dev',
      headers: bearer(authorToken),
    })
    const diagnosis = builtin
      .json()
      .items.find((item: { name: string }) => item.name === '开发排障')
    expect(diagnosis).toBeTruthy()

    const start = await app.inject({
      method: 'POST',
      url: `/hub/templates/${diagnosis.id}/start`,
      headers: bearer(authorToken),
      payload: { variables: { 目标: '修复登录 500', 上下文: 'server.log' } },
    })
    expect(start.statusCode).toBe(200)
    expect(start.json().installed).toContain('dev-diagnosis')
    expect(start.json().prompt).toContain('修复登录 500')
    cleanTargets.push(start.json().session.id)
  })
})
