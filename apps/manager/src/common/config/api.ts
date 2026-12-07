/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 管理端 API 基地址；末尾斜杠统一去掉，便于拼接路径。 */
export const apiBase = (import.meta.env.VITE_API_BASE ?? 'http://127.0.0.1:3000').replace(/\/$/, '')
