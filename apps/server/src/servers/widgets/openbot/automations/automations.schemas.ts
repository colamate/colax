/**
 * @name automations.schemas.ts
 * @description Server servers/widgets/openbot/automations/automations.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

export const CreateAutomationSchema = z.object({
  title: z.string().trim().min(1).max(255),
  prompt: z.string().trim().min(1).max(20_000),
  intervalMinutes: z.number().int().min(1).max(43_200),
  enabled: z.boolean().optional(),
})

export const UpdateAutomationSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    prompt: z.string().trim().min(1).max(20_000).optional(),
    intervalMinutes: z.number().int().min(1).max(43_200).optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
