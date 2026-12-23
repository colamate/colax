/**
 * @name audit.tsx
 * @description 审计日志：按操作前缀筛选管理端写操作记录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Input } from '@widget/ui/input'
import { Pagination } from '@widget/ui/pagination'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { cx } from '@widget/lib/cx'
import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { AuditItem } from '@widget/api/interface/audit'
import { formatDate } from '@widget/lib/format-date'
import styles from '@pages/audit/audit.module.css'

const PAGE_SIZE = 20

/** 审计日志：按操作前缀筛选管理端写操作记录。 */
export function Audit(props: { token: string }): ReactElement {
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const action = params.get('action')?.trim() ?? ''
  const page = pageParam(params)
  const [logs, setLogs] = useState<AuditItem[]>([])
  const [total, setTotal] = useState(0)
  const [input, setInput] = useState(action)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    setInput(action)
  }, [action])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (input.trim() !== action) {
        updateQuery({ action: input.trim() === '' ? undefined : input.trim(), page: undefined })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [input, action])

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
      <CardContent className={styles.body}>
        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <Input
              id="audit-action"
              name="audit-action"
              className={styles.searchInput}
              placeholder="按操作筛选，例如 user.status.update"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={busy}
          >
            <RefreshCw className={cx(busy && styles.spinning)} />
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
                <TableCell colSpan={6} className={styles.empty}>
                  {busy ? '加载中…' : '没有匹配的审计日志'}
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className={styles.time}>{formatDate(log.createdAt)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{log.actorKind}</Badge>
                    <div className={styles.actorId}>{log.actorId ?? '—'}</div>
                  </TableCell>
                  <TableCell className={styles.action}>{log.action}</TableCell>
                  <TableCell>
                    <div className={styles.targetKind}>{log.targetKind ?? '—'}</div>
                    <div className={styles.targetId}>{log.targetId ?? '—'}</div>
                  </TableCell>
                  <TableCell>
                    <code className={styles.code}>
                      {log.metadata === null ? '—' : JSON.stringify(log.metadata)}
                    </code>
                  </TableCell>
                  <TableCell className={styles.ip}>{log.ip ?? '—'}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          onPageChange={(next) => updateQuery({ page: next === 1 ? undefined : next })}
        />
      </CardContent>
    </Card>
  )
}
