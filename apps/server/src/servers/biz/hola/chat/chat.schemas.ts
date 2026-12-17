/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

const ChatAttachmentSchema = z.object({
  fileId: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(255),
  kind: z.enum(['file', 'image', 'link']).optional(),
  size: z.number().int().nonnegative().optional(),
})

export const FeedbackSchema = z.object({
  messageId: z.number().int().optional(),
  rating: z.enum(['like', 'dislike']),
  category: z.string().trim().max(64).optional(),
  note: z.string().trim().max(1000).optional(),
})

export const SendChatMessageSchema = z.object({
  text: z.string().trim().min(1).max(20_000),
  attachments: z.array(ChatAttachmentSchema).max(20).optional(),
})
