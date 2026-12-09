/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { LogOut, UserRound } from 'lucide-react'
import type { ReactElement } from 'react'

import { Avatar, AvatarFallback } from '@/widgets/ui/avatar'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { cn } from '@/widgets/lib/cn'
import type { Account } from '../../../../widgets/api/interface/auth'

export function AccountPanel(props: {
  account: Account | null
  email: string
  onSignOut(): void
}): ReactElement {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Avatar className="size-14">
          <AvatarFallback>
            <UserRound className="size-6" />
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="text-lg font-semibold">{props.account?.displayName ?? 'Hola 用户'}</div>
          <div className="truncate text-sm text-muted-foreground">{props.email}</div>
        </div>
      </div>

      <Card className="shadow-none">
        <CardContent className="space-y-2 p-4 text-sm">
          <MetaRow label="用户 ID" value={props.account?.id ?? '—'} mono />
          <MetaRow
            label="账号状态"
            value={props.account?.status === 'active' ? '正常' : '已停用'}
          />
          <MetaRow
            label="注册时间"
            value={
              props.account === null
                ? '—'
                : new Date(props.account.createdAt).toLocaleString('zh-CN')
            }
          />
        </CardContent>
      </Card>

      <Button
        variant="outline"
        className="w-full border-border text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={props.onSignOut}
      >
        <LogOut />
        退出登录
      </Button>
    </div>
  )
}

export function MetaRow(props: { label: string; value: string; mono?: boolean }): ReactElement {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{props.label}</span>
      <span
        className={cn('min-w-0 flex-1 truncate text-xs', props.mono === true && 'font-mono')}
        title={props.value}
      >
        {props.value}
      </span>
    </div>
  )
}
