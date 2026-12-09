/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Blocks } from 'lucide-react'
import type { ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'

export function ExtensionsPanel(props: { onOpenAssets(): void }): ReactElement {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        管理 Agents（角色）、Skills（技能）、MCP
        服务和插件市场。扩展会在新会话或下一次模型调用时生效。
      </p>
      <Card className="shadow-none">
        <CardContent className="flex items-center gap-3 p-4">
          <div className="grid size-10 place-items-center rounded-lg bg-muted">
            <Blocks className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">资产管理</div>
            <div className="text-xs text-muted-foreground">
              安装、启停与配置 Agents / Skills / MCPs / Plugin
            </div>
          </div>
          <Button onClick={props.onOpenAssets}>打开</Button>
        </CardContent>
      </Card>
    </div>
  )
}
