/**
 * @name mail.test.ts
 * @description SMTP 邮件投递真实链路测试：本地 SMTP stub 接收 6 位验证码正文。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createServer, type Server } from 'node:net'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { env } from '@common/libs/env.js'

// setupFiles 默认捕获邮件；本用例需要验证真实 nodemailer 投递，故解除全局 mock。
vi.unmock('@widget/auth/mail.service.js')
const { isMailConfigured, sendVerificationMail } = await import('@widget/auth/mail.service.js')

const original = {
  MAIL_DRIVER: env.MAIL_DRIVER,
  SMTP_HOST: env.SMTP_HOST,
  SMTP_PORT: env.SMTP_PORT,
  SMTP_SECURE: env.SMTP_SECURE,
  SMTP_USER: env.SMTP_USER,
  SMTP_PASS: env.SMTP_PASS,
}

let server: Server
let received = ''

/** 最小 SMTP 应答服务，仅用于验证 nodemailer 真实发出 DATA 内容。 */
async function startSmtpStub(): Promise<number> {
  server = createServer((socket) => {
    let inData = false
    socket.write('220 localhost ESMTP\r\n')
    socket.on('data', (chunk) => {
      const text = chunk.toString()
      if (inData) {
        received += text
        if (received.includes('\r\n.\r\n')) {
          inData = false
          socket.write('250 OK queued\r\n')
        }
        return
      }
      for (const line of text.split(/\r?\n/).filter(Boolean)) {
        if (line.startsWith('EHLO') || line.startsWith('HELO')) {
          socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n')
        } else if (line.startsWith('AUTH')) {
          socket.write('235 Authentication successful\r\n')
        } else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) {
          socket.write('250 OK\r\n')
        } else if (line === 'DATA') {
          inData = true
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n')
        } else if (line === 'QUIT') {
          socket.write('221 Bye\r\n')
          socket.end()
        } else {
          socket.write('250 OK\r\n')
        }
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('SMTP stub failed')
  return address.port
}

beforeAll(async () => {
  const port = await startSmtpStub()
  env.MAIL_DRIVER = 'smtp'
  env.SMTP_HOST = '127.0.0.1'
  env.SMTP_PORT = port
  env.SMTP_SECURE = false
  env.SMTP_USER = 'test-user'
  env.SMTP_PASS = 'test-pass'
})

afterAll(async () => {
  Object.assign(env, original)
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

describe('SMTP 邮件投递', () => {
  it('凭据齐全时判定已配置，并通过 SMTP 发出 6 位验证码', async () => {
    expect(isMailConfigured()).toBe(true)
    const delivery = await sendVerificationMail({
      to: 'receiver@example.com',
      code: '654321',
      link: 'https://ucenter.colamuse.com/verify-email?token=abc',
    })
    expect(delivery).toBe('smtp')
    expect(received).toContain('654321')
    expect(received).toContain('receiver@example.com')
  })
})
