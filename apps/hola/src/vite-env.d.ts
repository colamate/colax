/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string
  readonly VITE_PLATFORM?: string
  readonly VITE_DESKTOP_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
