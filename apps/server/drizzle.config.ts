/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { resolve } from 'node:path'

import { config } from 'dotenv'
import { defineConfig } from 'drizzle-kit'

// drizzle-kit evaluates this config with the package directory as cwd.
config({
  path: [resolve(process.cwd(), '../../.env'), resolve(process.cwd(), '.env')],
  quiet: true,
})

export default defineConfig({
  dialect: 'mysql',
  schema: './src/servers/common/database/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'mysql://colax:colax@127.0.0.1:3306/colax',
  },
  strict: true,
  verbose: true,
})
