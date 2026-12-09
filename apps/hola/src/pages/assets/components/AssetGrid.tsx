/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Pencil, Trash2 } from 'lucide-react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { Switch } from '@/widgets/ui/switch'

export function AssetGrid(props: {
  items: Array<{
    id: string
    name: string
    meta: string
    description: string
    enabled: boolean
  }>
  emptyText: string
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onToggle: (id: string, enabled: boolean) => void
}): ReactElement {
  if (props.items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
        {props.emptyText}
      </div>
    )
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {props.items.map((item) => (
        <Card key={item.id}>
          <CardContent className="flex h-full flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold">{item.name}</span>
              <Badge variant="secondary" className="ml-auto">
                {item.meta}
              </Badge>
            </div>
            <p className="line-clamp-3 flex-1 break-all text-xs leading-5 text-muted-foreground">
              {item.description === '' ? '无配置' : item.description}
            </p>
            <div className="flex items-center justify-between">
              <Switch
                checked={item.enabled}
                onCheckedChange={(checked) => props.onToggle(item.id, checked)}
                aria-label="启用"
              />
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label="编辑"
                  onClick={() => props.onEdit(item.id)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-destructive hover:text-destructive"
                  aria-label="删除"
                  onClick={() => props.onDelete(item.id)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
