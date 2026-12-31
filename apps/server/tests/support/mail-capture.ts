/**
 * @name mail-capture.ts
 * @description Vitest 全局邮件捕获：拦截发信并保留验证码/链接，供注册校验用例走真实闭环。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { vi } from 'vitest'

export interface CapturedMail {
  to: string
  code: string
  link: string
}

export const mailOutbox: CapturedMail[] = []

vi.mock('@widget/auth/mail.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@widget/auth/mail.service.js')>()
  return {
    ...actual,
    sendVerificationMail: async (mail: CapturedMail) => {
      mailOutbox.push(mail)
      return 'console' as const
    },
  }
})

/** 取指定邮箱最近一封校验邮件；缺失时抛错避免静默跳过验证。 */
export function lastVerificationMail(email: string): CapturedMail {
  const found = mailOutbox.toReversed().find((item) => item.to === email.toLowerCase())
  if (!found) throw new Error(`No verification mail captured for ${email}`)
  return found
}
