/**
 * @name global-setup.ts
 * @description vitest global setup: seed once, before any worker starts. Kept out of
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { seedTestDatabase } from '@support/database.js'

/**
 * vitest global setup: seed once, before any worker starts. Kept out of
 * per-file setup so parallel workers never re-seed concurrently.
 */
export async function setup(): Promise<void> {
  await seedTestDatabase()
}
