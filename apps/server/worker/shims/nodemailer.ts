/**
 * @name nodemailer.ts
 * @description Cloudflare Workers 不支持 SMTP；显式提示使用 Resend / Webhook 邮件渠道。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Worker 环境占位实现：调用即抛出明确配置错误。 */
export function createTransport(): never {
  throw new Error('SMTP is unavailable on Cloudflare Workers; use MAIL_DRIVER=resend or webhook')
}
