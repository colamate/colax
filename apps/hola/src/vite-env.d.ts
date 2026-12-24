/**
 * @name vite-env.d.ts
 * @description Hola vite-env.d.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string
  readonly VITE_PLATFORM?: string
  readonly VITE_DESKTOP_API_BASE?: string
  /** 构建版本：online 仅提供云端在线版桌面端；缺省为统一桌面版（支持云/本地双模式）。 */
  readonly VITE_HOLA_EDITION?: 'online'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
