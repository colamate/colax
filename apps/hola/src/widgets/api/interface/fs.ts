/**
 * @name fs.ts
 * @description 本机目录选择器的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 目录选择器中的一个子目录。 */
export interface DirectoryOption {
  readonly name: string
  readonly path: string
}

/** 一层目录列举结果。 */
export interface DirectoryListing {
  readonly path: string
  readonly parent: string | null
  readonly home: string
  readonly directories: readonly DirectoryOption[]
}

/** 新建目录请求参数。 */
export interface CreateDirectoryInput {
  readonly parentPath?: string
  readonly name: string
}

/** 新建目录结果。 */
export interface CreateDirectoryResult {
  readonly directory: DirectoryOption
}
