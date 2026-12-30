/**
 * @name mail.service.ts
 * @description 邮箱校验邮件投递：console（开发）/ Resend / 通用 Webhook，兼容 Node 与 Workers。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { badRequest } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import { signState } from '@common/libs/secret.js'

export interface VerificationMail {
  to: string
  code: string
  link: string
}

/** 判断生产环境是否已配置可投递的邮件驱动。 */
export function isMailConfigured(): boolean {
  if (env.MAIL_DRIVER === 'console') return env.NODE_ENV !== 'production'
  if (env.MAIL_DRIVER === 'resend') return env.RESEND_API_KEY !== ''
  return env.MAIL_WEBHOOK_URL !== ''
}

function mailContent(mail: VerificationMail): { subject: string; text: string; html: string } {
  const subject = '验证你的 Hola 邮箱'
  const text = `你的 Hola 邮箱验证码为 ${mail.code}，10 分钟内有效。\n\n也可直接打开验证链接：\n${mail.link}\n\n若非本人操作请忽略此邮件。`
  const html = `<div style="font-family:sans-serif;line-height:1.6"><h2>验证你的 Hola 邮箱</h2><p>验证码：<strong style="font-size:24px;letter-spacing:4px">${mail.code}</strong></p><p>10 分钟内有效，也可直接 <a href="${mail.link}">点击验证邮箱</a>。</p><p>若非本人操作请忽略此邮件。</p></div>`
  return { subject, text, html }
}

async function sendViaResend(mail: VerificationMail, content: ReturnType<typeof mailContent>) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [mail.to],
      subject: content.subject,
      text: content.text,
      html: content.html,
    }),
  })
  if (!response.ok) {
    throw badRequest('Verification email delivery failed', 'MAIL_DELIVERY_FAILED')
  }
}

async function sendViaWebhook(mail: VerificationMail, content: ReturnType<typeof mailContent>) {
  const url = new URL(env.MAIL_WEBHOOK_URL)
  const isLoopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost'
  if (url.protocol !== 'https:' && !(isLoopback && url.protocol === 'http:')) {
    throw badRequest('Invalid mail webhook URL', 'MAIL_NOT_CONFIGURED')
  }

  const body = JSON.stringify({
    from: env.MAIL_FROM,
    to: mail.to,
    subject: content.subject,
    text: content.text,
    html: content.html,
    code: mail.code,
    link: mail.link,
  })
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  const signature = await signState(body)
  if (env.MAIL_WEBHOOK_SECRET !== '') {
    headers['x-colax-mail-signature'] = signature
  }
  const response = await fetch(url, { method: 'POST', headers, body })
  if (!response.ok) {
    throw badRequest('Verification email delivery failed', 'MAIL_DELIVERY_FAILED')
  }
}

/**
 * 发送邮箱验证码与验证链接；生产环境要求配置真实投递渠道。
 *
 * @param mail 收件人、6 位验证码与一次性验证链接
 * @returns 发送完成后 resolve
 * @throws 未配置发信渠道或上游投递失败时抛出 AppError
 */
export async function sendVerificationMail(mail: VerificationMail): Promise<void> {
  if (!isMailConfigured()) {
    throw badRequest('Email delivery is not configured', 'MAIL_NOT_CONFIGURED')
  }
  const content = mailContent(mail)
  if (env.MAIL_DRIVER === 'resend') {
    await sendViaResend(mail, content)
    return
  }
  if (env.MAIL_DRIVER === 'webhook') {
    await sendViaWebhook(mail, content)
    return
  }
  // 开发态通过服务端日志投递，不把验证码返回给客户端，保持校验链路真实。
  console.info(`[auth][verify-mail] to=${mail.to} code=${mail.code} link=${mail.link}`)
}
