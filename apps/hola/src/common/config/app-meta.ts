/**
 * @name app-meta.ts
 * @description 当前部署版本，直接取自包的 `package.json`，随发版自动更新。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import packageJson from '../../../package.json'

/**
 * 当前部署版本，直接取自包的 `package.json`，随发版自动更新。
 * 设置弹窗页脚展示该值，方便确认线上实际部署的版本。
 */
export const APP_VERSION: string = packageJson.version
