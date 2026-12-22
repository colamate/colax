/**
 * @name fs.ts
 * @description 本机目录选择器接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { DirectoryListing } from '@widget/api/interface/fs'
import { request } from '@widget/api/lib/client'

/** 本机目录选择器接口。 */
export const fsApi = {
  /** 列举指定目录下的可见子目录；省略 path 时返回用户主目录。 */
  listDirectories(path?: string): Promise<DirectoryListing> {
    const query = path === undefined || path === '' ? '' : `?path=${encodeURIComponent(path)}`
    return request<DirectoryListing>(`/openbot/fs/directories${query}`, { method: 'GET' })
  },
}
