/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254))
export const PasswordSchema = z.string().min(8).max(128)

export const RegisterSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  displayName: z.string().trim().min(1).max(64).optional(),
})

export const LoginSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
})

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1).max(512),
})

export const LogoutSchema = RefreshSchema

export type RegisterInput = z.infer<typeof RegisterSchema>
export type LoginInput = z.infer<typeof LoginSchema>
export type RefreshInput = z.infer<typeof RefreshSchema>
