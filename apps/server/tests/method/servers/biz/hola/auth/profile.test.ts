/**
 * @name profile.test.ts
 * @description 个人中心资料读写、结构化经历与字段校验自动化测试。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { userRoles, users } from '@common/database/schema.js'
import { signAccessToken } from '@common/libs/jwt.js'
import { hashPassword } from '@common/libs/password.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const DOMAIN = '@colax.profile.test'
let app: FastifyInstance
let accessToken: string
let userId: string

function bearer(): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  userId = randomUUID()
  const email = `profile-${Date.now()}${DOMAIN}`
  await db.insert(users).values({
    id: userId,
    email,
    passwordHash: await hashPassword('password-123'),
    displayName: 'Initial Name',
    emailVerifiedAt: new Date(),
  })
  await db.insert(userRoles).values({ userId, roleCode: 'user' })
  accessToken = await signAccessToken({
    sub: userId,
    kind: 'user',
    roles: ['user'],
    permissions: [],
  })
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('GET /me/profile & PATCH /me/profile', () => {
  it('requires authentication', async () => {
    const response = await app.inject({ method: 'GET', url: '/me/profile' })
    expect(response.statusCode).toBe(401)
  })

  it('persists profile fields and structured experience arrays', async () => {
    const payload = {
      displayName: '林晓',
      githubUrl: 'https://github.com/dbxiao',
      country: '中国',
      workExperience: [
        {
          company: 'ColaJS',
          role: '架构师',
          startDate: '2023-01',
          endDate: '',
          description: '负责 AI 工作台架构',
        },
      ],
      education: [
        {
          school: '示例大学',
          degree: '本科',
          major: '计算机科学',
          startDate: '2016-09',
          endDate: '2020-06',
          description: '',
        },
      ],
      bio: '独立开发者，关注 AI 与本地优先工具。',
    }

    const update = await app.inject({
      method: 'PATCH',
      url: '/me/profile',
      headers: bearer(),
      payload,
    })
    expect(update.statusCode).toBe(200)
    expect(update.json().profile).toMatchObject({
      displayName: payload.displayName,
      githubUrl: payload.githubUrl,
      country: payload.country,
      workExperience: payload.workExperience,
      education: payload.education,
      bio: payload.bio,
    })
    expect(update.json().oauth).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: 'google', connected: false }),
        expect.objectContaining({ provider: 'github', connected: false }),
      ]),
    )

    const stored = await app.inject({ method: 'GET', url: '/me/profile', headers: bearer() })
    expect(stored.statusCode).toBe(200)
    expect(stored.json().profile).toEqual(update.json().profile)

    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer() })
    expect(me.json().user.displayName).toBe('林晓')
    expect(me.json().profile.bio).toBe(payload.bio)
  })

  it('rejects invalid GitHub URLs and oversized bios', async () => {
    const invalidUrl = await app.inject({
      method: 'PATCH',
      url: '/me/profile',
      headers: bearer(),
      payload: { githubUrl: 'javascript:alert(1)' },
    })
    expect(invalidUrl.statusCode).toBe(400)
    expect(invalidUrl.json().error.code).toBe('VALIDATION_ERROR')

    const oversized = await app.inject({
      method: 'PATCH',
      url: '/me/profile',
      headers: bearer(),
      payload: { bio: 'x'.repeat(2001) },
    })
    expect(oversized.statusCode).toBe(400)
    expect(oversized.json().error.code).toBe('VALIDATION_ERROR')
  })
})
