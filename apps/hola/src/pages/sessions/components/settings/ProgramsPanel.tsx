/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Badge } from '@/widgets/ui/badge'
import { Card, CardContent } from '@/widgets/ui/card'

export function ProgramsPanel(): ReactElement {
  const programs = [
    { name: 'Gmail', description: '读取邮件、生成回复草稿' },
    { name: '百度搜索', description: '在对话中检索实时网页信息' },
    { name: '百度网盘', description: '挂载文件与目录作为会话资源' },
  ]
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        程序会把第三方服务接入 Hola 的对话能力。以下入口为下一阶段规划，当前版本暂未开放。
      </p>
      <div className="space-y-2">
        {programs.map((item) => (
          <Card key={item.name} className="shadow-none">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{item.name}</div>
                <div className="text-xs text-muted-foreground">{item.description}</div>
              </div>
              <Badge variant="outline">敬请期待</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
