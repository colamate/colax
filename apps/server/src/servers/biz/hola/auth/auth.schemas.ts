/**
 * @name auth.schemas.ts
 * @description Server servers/biz/hola/auth/auth.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254))
export const PasswordSchema = z.string().min(8).max(128)

export const RegisterSchema = z
  .object({
    email: EmailSchema,
    password: PasswordSchema,
    displayName: z.string().trim().min(1).max(64).optional(),
    /** 用户名与 displayName 等价，供注册表单提交。 */
    username: z.string().trim().min(1).max(64).optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/)
      .optional(),
    token: z.string().min(16).max(512).optional(),
  })
  .refine((value) => value.code !== undefined || value.token !== undefined, {
    message: 'Provide a 6-digit verification code',
  })

export const LoginSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
})

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1).max(512),
})

export const LogoutSchema = RefreshSchema

export const EmailVerifySchema = z
  .object({
    email: EmailSchema,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/)
      .optional(),
    token: z.string().min(16).max(512).optional(),
  })
  .refine((value) => value.code !== undefined || value.token !== undefined, {
    message: 'Provide code or token',
  })

export const EmailCodeSchema = z.object({ email: EmailSchema })
export const EmailResendSchema = z.object({ email: EmailSchema })

export const EmailChangeRequestSchema = z.object({ newEmail: EmailSchema })

export const EmailChangeConfirmSchema = z
  .object({
    newEmail: EmailSchema,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/)
      .optional(),
    token: z.string().min(16).max(512).optional(),
  })
  .refine((value) => value.code !== undefined || value.token !== undefined, {
    message: 'Provide code or token',
  })

export const OAuthTicketSchema = z.object({ ticket: z.string().min(16).max(512) })

export const OAuthProviderParamSchema = z.enum(['google', 'github'])

export type RegisterInput = z.infer<typeof RegisterSchema>
export type LoginInput = z.infer<typeof LoginSchema>
export type RefreshInput = z.infer<typeof RefreshSchema>
export type EmailVerifyInput = z.infer<typeof EmailVerifySchema>
export type EmailChangeConfirmInput = z.infer<typeof EmailChangeConfirmSchema>
