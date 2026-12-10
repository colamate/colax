/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import packageJson from '../../../package.json'

/**
 * 当前部署版本，直接取自包的 `package.json`，随发版自动更新。
 * 设置弹窗页脚展示该值，方便确认线上实际部署的版本。
 */
export const APP_VERSION: string = packageJson.version
