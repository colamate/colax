/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Alert } from '@/widgets/ui/alert'
import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { Input } from '@/widgets/ui/input'
import { Pagination } from '@/widgets/ui/pagination'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/widgets/ui/table'
import { cn } from '@/widgets/lib/cn'
import { api } from '../../widgets/api/api'
import type { AuditItem } from '../../widgets/api/interface/audit'
import { formatDate } from '../../widgets/lib/format-date'

const PAGE_SIZE = 20

/** 审计日志：按操作前缀筛选管理端写操作记录。 */
export function Audit(props: { token: string }): ReactElement {
  const [logs, setLogs] = useState<AuditItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [input, setInput] = useState('')
  const [action, setAction] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => setAction(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    api
      .listAuditLogs(props.token, {
        action: action === '' ? undefined : action,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((result) => {
        if (cancelled) {
          return
        }
        setLogs(result.items)
        setTotal(result.total)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : '加载审计日志失败')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBusy(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [props.token, action, page, reloadKey])

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="audit-action"
              name="audit-action"
              className="pl-8"
              placeholder="按操作筛选，例如 user.status.update"
              value={input}
              onChange={(event) => {
                setInput(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={busy}
          >
            <RefreshCw className={cn(busy && 'animate-spin')} />
            刷新
          </Button>
        </div>

        {error !== null && (
          <Alert variant="destructive" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>时间</TableHead>
              <TableHead>操作者</TableHead>
              <TableHead>操作</TableHead>
              <TableHead>对象</TableHead>
              <TableHead>详情</TableHead>
              <TableHead>IP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  {busy ? '加载中…' : '没有匹配的审计日志'}
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDate(log.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{log.actorKind}</Badge>
                    <div className="mt-1 break-all text-xs text-muted-foreground">
                      {log.actorId ?? '—'}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {log.action}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{log.targetKind ?? '—'}</div>
                    <div className="break-all text-xs text-muted-foreground">
                      {log.targetId ?? '—'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <code className="block max-w-72 whitespace-pre-wrap break-all rounded bg-muted px-2 py-1 text-[11px]">
                      {log.metadata === null ? '—' : JSON.stringify(log.metadata)}
                    </code>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {log.ip ?? '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </CardContent>
    </Card>
  )
}
