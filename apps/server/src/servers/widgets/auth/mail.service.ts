/**
 * @name mail.service.ts
 * @description 邮箱校验邮件投递：console（开发）、SMTP（Node）、Resend / Webhook（HTTP，Workers 兼容）。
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

export type MailDelivery = 'console' | 'smtp' | 'resend' | 'webhook'

/** 判断当前环境是否已配置可真实投递的邮件渠道。 */
export function isMailConfigured(): boolean {
  if (env.MAIL_DRIVER === 'console') return env.NODE_ENV !== 'production'
  if (env.MAIL_DRIVER === 'smtp') {
    return env.SMTP_HOST !== '' && env.SMTP_USER !== '' && env.SMTP_PASS !== ''
  }
  if (env.MAIL_DRIVER === 'resend') return env.RESEND_API_KEY !== ''
  return env.MAIL_WEBHOOK_URL !== ''
}

function mailContent(mail: VerificationMail): { subject: string; text: string; html: string } {
  const subject = '你的 Hola 注册验证码'
  const text = `你的 Hola 注册验证码为 ${mail.code}，10 分钟内有效。\n\n请在注册页面输入该验证码完成注册；若非本人操作请忽略此邮件。\n\n备用校验链接：${mail.link}`
  const html = `<div style="font-family:sans-serif;line-height:1.6"><h2>你的 Hola 注册验证码</h2><p>验证码：<strong style="font-size:24px;letter-spacing:4px">${mail.code}</strong></p><p>请在注册页面输入该验证码完成注册，10 分钟内有效。若非本人操作请忽略此邮件。</p></div>`
  return { subject, text, html }
}

async function sendViaSmtp(mail: VerificationMail, content: ReturnType<typeof mailContent>) {
  // Worker 通过 wrangler alias 将 nodemailer 映射到不支持 SMTP 的 shim；Node 端按需加载。
  const nodemailer = await import('nodemailer')
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  })
  await transport.sendMail({
    from: env.MAIL_FROM,
    to: mail.to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  })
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
  if (env.MAIL_WEBHOOK_SECRET !== '') {
    headers['x-colax-mail-signature'] = await signState(body)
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
 * @returns 实际使用的投递渠道，供前端区分开发日志与真实邮件
 * @throws 未配置发信渠道或上游投递失败时抛出 AppError
 */
export async function sendVerificationMail(mail: VerificationMail): Promise<MailDelivery> {
  if (!isMailConfigured()) {
    throw badRequest('Email delivery is not configured', 'MAIL_NOT_CONFIGURED')
  }
  const content = mailContent(mail)
  if (env.MAIL_DRIVER === 'smtp') {
    await sendViaSmtp(mail, content)
    return 'smtp'
  }
  if (env.MAIL_DRIVER === 'resend') {
    await sendViaResend(mail, content)
    return 'resend'
  }
  if (env.MAIL_DRIVER === 'webhook') {
    await sendViaWebhook(mail, content)
    return 'webhook'
  }
  // 开发态通过服务端日志投递，不把验证码返回给客户端，保持校验链路真实。
  console.info(`[auth][verify-mail] to=${mail.to} code=${mail.code} link=${mail.link}`)
  return 'console'
}
