/**
 * @name email-verification.service.ts
 * @description 邮箱 6 位验证码与一次性验证链接的签发、校验、重发与换邮箱闭环。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, gt, isNull } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { emailVerifications, users } from '@common/database/schema.js'
import { badRequest, conflict, forbidden, tooManyRequests } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import {
  constantTimeEqual,
  hashVerificationCode,
  randomSixDigitCode,
  randomToken,
  sha256Hex,
} from '@common/libs/secret.js'
import {
  isMailConfigured,
  sendVerificationMail,
  type MailDelivery,
} from '@widget/auth/mail.service.js'

/** 验证码与链接有效期（秒）。 */
export const VERIFICATION_TTL_SECONDS = 600
const MAX_ATTEMPTS = 5
const RESEND_COOLDOWN_SECONDS = 60
const RESEND_HOURLY_LIMIT = 5

export type VerificationPurpose = 'register' | 'change_email'

function appPublicUrl(): string {
  const base = (env.APP_PUBLIC_URL || 'http://127.0.0.1:5177').replace(/\/+$/, '')
  return base
}

/**
 * 为指定邮箱签发一次性 6 位码与验证链接，并投递邮件。
 *
 * @param email 已规范化的目标邮箱
 * @param userId 关联用户（change_email 场景为当前登录用户）
 * @param purpose 用途：注册校验或换邮箱校验
 */
export async function issueEmailVerification(
  email: string,
  userId: string | null,
  purpose: VerificationPurpose,
): Promise<MailDelivery> {
  if (!isMailConfigured()) {
    throw badRequest('Email delivery is not configured', 'MAIL_NOT_CONFIGURED')
  }

  const code = randomSixDigitCode()
  const token = randomToken()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_SECONDS * 1000)

  await db.insert(emailVerifications).values({
    id: randomUUID(),
    email,
    userId,
    purpose,
    codeHash: await hashVerificationCode(email, code),
    tokenHash: await sha256Hex(token),
    expiresAt,
    attempts: 0,
    consumedAt: null,
    createdAt: now,
  })

  const link = `${appPublicUrl()}/verify-email?token=${token}&email=${encodeURIComponent(email)}&mode=${purpose}`
  return sendVerificationMail({ to: email, code, link })
}

interface VerificationRow {
  id: string
  email: string
  userId: string | null
  purpose: string
  codeHash: string
  tokenHash: string
  expiresAt: Date
  attempts: number
  consumedAt: Date | null
}

/**
 * 发送注册验证码：只发码、不创建用户，并限制 60 秒冷却与每小时次数。
 *
 * @param email 待注册邮箱
 * @returns 验证码有效期与投递渠道
 * @throws 邮箱已注册、邮件渠道未配置或触发限流时抛出 AppError
 */
export async function issueRegistrationCode(email: string): Promise<{
  verification: { email: string; expiresIn: number; channel: 'code'; delivery: MailDelivery }
}> {
  if (!isMailConfigured()) {
    throw badRequest('Email delivery is not configured', 'MAIL_NOT_CONFIGURED')
  }
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)
  if (existing) throw conflict('Email is already registered', 'EMAIL_TAKEN')

  const since = new Date(Date.now() - 3600 * 1000)
  const recent = await db
    .select({ createdAt: emailVerifications.createdAt })
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, email),
        eq(emailVerifications.purpose, 'register'),
        gt(emailVerifications.createdAt, since),
      ),
    )
    .orderBy(desc(emailVerifications.createdAt))

  if (recent.length >= RESEND_HOURLY_LIMIT) {
    throw tooManyRequests('Too many verification emails', 'VERIFICATION_RATE_LIMITED')
  }
  const latest = recent[0]?.createdAt ? new Date(recent[0].createdAt).getTime() : 0
  if (Date.now() - latest < RESEND_COOLDOWN_SECONDS * 1000) {
    throw tooManyRequests('Please wait before resending', 'VERIFICATION_RATE_LIMITED')
  }
  const delivery = await issueEmailVerification(email, null, 'register')
  return { verification: { email, expiresIn: VERIFICATION_TTL_SECONDS, channel: 'code', delivery } }
}

/** 消费同一邮箱最新一条未过期的验证码；只匹配最新一条，防止旧验证码通过。 */
export async function consumeVerification(
  email: string,
  purpose: VerificationPurpose,
  code?: string,
  token?: string,
): Promise<VerificationRow> {
  if (code === undefined && token === undefined) {
    throw badRequest('Provide a 6-digit code or verification link', 'INVALID_VERIFICATION_CODE')
  }

  const [row] = (await db
    .select()
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, email),
        eq(emailVerifications.purpose, purpose),
        isNull(emailVerifications.consumedAt),
        gt(emailVerifications.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1)) as VerificationRow[]

  if (!row) throw badRequest('Verification code expired', 'VERIFICATION_EXPIRED')
  if (row.attempts >= MAX_ATTEMPTS) {
    throw tooManyRequests('Too many failed verification attempts', 'VERIFICATION_EXPIRED')
  }

  const expectedCode = constantTimeEqual(
    row.codeHash,
    await hashVerificationCode(email, code ?? ''),
  )
  const expectedToken =
    token !== undefined && constantTimeEqual(row.tokenHash, await sha256Hex(token))
  if (!(code !== undefined ? expectedCode : expectedToken)) {
    await db
      .update(emailVerifications)
      .set({ attempts: row.attempts + 1 })
      .where(eq(emailVerifications.id, row.id))
    throw badRequest('Invalid verification code', 'INVALID_VERIFICATION_CODE')
  }

  await db
    .update(emailVerifications)
    .set({ consumedAt: new Date() })
    .where(eq(emailVerifications.id, row.id))
  return row
}

/**
 * 校验注册邮箱并激活账号。
 *
 * @param email 注册邮箱
 * @param code 6 位验证码，与 token 二选一
 * @param token 邮件链接中的一次性 token
 * @returns 已激活用户的 ID
 */
export async function verifyRegistration(
  email: string,
  code?: string,
  token?: string,
): Promise<{ userId: string }> {
  const row = await consumeVerification(email, 'register', code, token)
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user) throw badRequest('Account no longer exists', 'ACCOUNT_MISSING')
  if (user.emailVerifiedAt === null) {
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id))
  }
  return { userId: row.userId ?? user.id }
}

/**
 * 对未验证账号重发验证码与验证链接，限制冷却与每小时次数。
 *
 * @param email 注册邮箱
 */
export async function resendRegistrationVerification(email: string): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (user === undefined) throw badRequest('Account no longer exists', 'ACCOUNT_MISSING')
  if (user.emailVerifiedAt !== null) {
    throw badRequest('Email is already verified', 'EMAIL_ALREADY_VERIFIED')
  }

  const since = new Date(Date.now() - 3600 * 1000)
  const recent = await db
    .select({ createdAt: emailVerifications.createdAt })
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, email),
        eq(emailVerifications.purpose, 'register'),
        gt(emailVerifications.createdAt, since),
      ),
    )
    .orderBy(desc(emailVerifications.createdAt))

  if (recent.length >= RESEND_HOURLY_LIMIT) {
    throw tooManyRequests('Too many verification emails', 'VERIFICATION_RATE_LIMITED')
  }
  const latest = recent[0]?.createdAt ? new Date(recent[0].createdAt).getTime() : 0
  if (Date.now() - latest < RESEND_COOLDOWN_SECONDS * 1000) {
    throw tooManyRequests('Please wait before resending', 'VERIFICATION_RATE_LIMITED')
  }
  await issueEmailVerification(email, user.id, 'register')
}

/**
 * 已登录用户申请更换邮箱：向新邮箱发送校验码，旧邮箱保持有效直至确认。
 *
 * @param userId 当前登录用户 ID
 * @param newEmail 拟更换的新邮箱
 */
export async function requestEmailChange(userId: string, newEmail: string): Promise<void> {
  const [current] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!current) throw forbidden('Account no longer exists', 'ACCOUNT_MISSING')
  if (current.email === newEmail) throw badRequest('Email is unchanged', 'EMAIL_UNCHANGED')

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, newEmail))
    .limit(1)
  if (taken) throw conflict('Email is already registered', 'EMAIL_TAKEN')

  const since = new Date(Date.now() - 3600 * 1000)
  const recent = await db
    .select({ createdAt: emailVerifications.createdAt })
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, newEmail),
        eq(emailVerifications.purpose, 'change_email'),
        gt(emailVerifications.createdAt, since),
      ),
    )
    .orderBy(desc(emailVerifications.createdAt))
  if (recent.length >= RESEND_HOURLY_LIMIT) {
    throw tooManyRequests('Too many verification emails', 'VERIFICATION_RATE_LIMITED')
  }
  await issueEmailVerification(newEmail, userId, 'change_email')
}

/**
 * 校验新邮箱验证码并生效换邮箱；成功后新邮箱即视为已验证。
 *
 * @param userId 当前登录用户 ID
 * @param newEmail 拟更换的新邮箱
 * @param code 6 位验证码，与 token 二选一
 * @param token 邮件链接中的一次性 token
 */
export async function confirmEmailChange(
  userId: string,
  newEmail: string,
  code?: string,
  token?: string,
): Promise<void> {
  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, newEmail))
    .limit(1)
  if (taken && taken.id !== userId) throw conflict('Email is already registered', 'EMAIL_TAKEN')

  await consumeVerification(newEmail, 'change_email', code, token)
  await db
    .update(users)
    .set({ email: newEmail, emailVerifiedAt: new Date() })
    .where(eq(users.id, userId))
}
