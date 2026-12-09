/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Bot } from 'lucide-react'

import { Avatar, AvatarFallback } from '@/widgets/ui/avatar'
import { Badge } from '@/widgets/ui/badge'
import { Card, CardContent } from '@/widgets/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/widgets/ui/dialog'
import { AI_PRODUCTS } from '../../lib/ui-text'

/** AI 产品占位弹窗：能力上线前只做敬请期待展示。 */
export function AiProductsDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>AI 产品</DialogTitle>
          <DialogDescription>这些入口正在规划中，当前版本先专注对话体验。</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {AI_PRODUCTS.map((item) => (
            <Card key={item.name} className="shadow-none">
              <CardContent className="flex items-center gap-3 p-3">
                <Avatar className="size-9">
                  <AvatarFallback>
                    <Bot className="size-4" />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{item.name}</div>
                  <div className="text-xs text-muted-foreground">{item.description}</div>
                </div>
                <Badge variant="outline">敬请期待</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
