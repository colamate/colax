/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'

import type { MeResponse } from '../../widgets/apis/client'
import { formatDate } from '../../widgets/libs/format-date'

/** 个人中心：账号信息、角色与权限。 */
export function Profile(props: { me: MeResponse | null; loading: boolean }) {
  if (props.me === null) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground">
          {props.loading ? '加载中…' : '暂无数据'}
        </CardContent>
      </Card>
    )
  }

  const { manager, roles, permissions } = props.me

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">账号信息</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Info label="显示名称" value={manager.displayName} />
          <Info label="邮箱" value={manager.email} />
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">状态</div>
            <Badge variant={manager.status === 'active' ? 'success' : 'destructive'}>
              {manager.status === 'active' ? '启用' : '禁用'}
            </Badge>
          </div>
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">账号 ID</div>
            <button
              type="button"
              className="flex max-w-full items-center gap-1.5 text-left font-mono text-xs hover:text-primary"
              onClick={() => {
                void navigator.clipboard.writeText(manager.id).then(
                  () => toast.success('账号 ID 已复制'),
                  () => toast.error('复制失败'),
                )
              }}
            >
              <span className="truncate">{manager.id}</span>
              <Copy className="size-3 shrink-0" />
            </button>
          </div>
          <Info label="创建时间" value={formatDate(manager.createdAt)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">角色与权限</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">角色</div>
            <div className="flex flex-wrap gap-1.5">
              {roles.length === 0 ? (
                <span className="text-sm text-muted-foreground">无</span>
              ) : (
                roles.map((role) => (
                  <Badge key={role} variant="default">
                    {role}
                  </Badge>
                ))
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">权限</div>
            <div className="flex flex-wrap gap-1.5">
              {permissions.length === 0 ? (
                <span className="text-sm text-muted-foreground">无</span>
              ) : (
                permissions.map((permission) => (
                  <Badge key={permission} variant="secondary">
                    {permission}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Info(props: { label: string; value: string }): ReactElement {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-xs text-muted-foreground">{props.label}</div>
      <div className="truncate text-sm" title={props.value}>
        {props.value}
      </div>
    </div>
  )
}
