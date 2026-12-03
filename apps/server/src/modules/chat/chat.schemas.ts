import { z } from 'zod'

export const SendChatMessageSchema = z.object({
  text: z.string().trim().min(1).max(20_000),
})
