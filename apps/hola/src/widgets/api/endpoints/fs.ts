/**
 * @name fs.ts
 * @description 本机目录选择器接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  CreateDirectoryInput,
  CreateDirectoryResult,
  DirectoryListing,
} from '@widget/api/interface/fs'
import { request } from '@widget/api/lib/client'

/** 本机目录选择器接口。 */
export const fsApi = {
  /** 列举指定目录下的可见子目录；云端返回个人目录，本地返回用户主目录。 */
  listDirectories(path?: string): Promise<DirectoryListing> {
    const query = path === undefined || path === '' ? '' : `?path=${encodeURIComponent(path)}`
    return request<DirectoryListing>(`/openbot/fs/directories${query}`, { method: 'GET' })
  },
  /** 在指定父目录下新建工作目录（云端受个人目录隔离约束）。 */
  createDirectory(input: CreateDirectoryInput): Promise<CreateDirectoryResult> {
    return request<CreateDirectoryResult>('/openbot/fs/directories', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
}
