/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 通用服务端错误包络约束。 */

export interface ErrorBody {
  readonly error?: { readonly code?: string; readonly message?: string }
}
