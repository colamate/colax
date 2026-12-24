/**
 * @name drizzle.sqlite.config.ts
 * @description SQLite schema 的 Drizzle 生成配置，用于生成本地版本建表 SQL。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/servers/common/database/schema.sqlite.ts',
  out: './drizzle-sqlite',
  strict: true,
  verbose: true,
})
