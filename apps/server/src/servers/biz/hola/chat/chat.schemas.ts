/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

export const SendChatMessageSchema = z.object({
  text: z.string().trim().min(1).max(20_000),
})
