/**
 * @name useChatCommands.ts
 * @description 读取本地命令贡献并合并 Host 命令目录；Host 目录请求失败时保留本地目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useMemo, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { HostChatCommand } from '../../../../widgets/api/interface/commands'
import type { CommandContribution } from '@/widgets/plugins'
import { useContributions } from '@/widgets/plugins/react'
import { mergeHostCommands } from '../../lib/slash-commands'

/**
 * 读取本地命令贡献并合并 Host 命令目录；Host 目录请求失败时保留本地目录。
 *
 * @returns 按贡献点顺序排列的合并命令列表
 */
export function useChatCommands(): readonly CommandContribution[] {
  const local = useContributions('command')
  const [host, setHost] = useState<readonly HostChatCommand[] | null>(null)

  useEffect(() => {
    let active = true
    api
      .listChatCommands()
      .then((result) => {
        if (active) setHost(result.commands)
      })
      .catch(() => {
        if (active) setHost(null)
      })
    return () => {
      active = false
    }
  }, [])

  return useMemo(() => {
    if (host === null) return local
    return mergeHostCommands(local, host)
  }, [local, host])
}
