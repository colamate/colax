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
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
