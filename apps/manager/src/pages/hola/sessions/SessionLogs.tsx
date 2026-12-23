/**
 * @name SessionLogs.tsx
 * @description 会话日志页：按搜索类目检索跨用户会话，并打开详情与对话预览。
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@widget/ui/table'
import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { AdminSessionItem, OperatorItem, SessionSearchField } from '@widget/api/interface/hola'
import { cx } from '@widget/lib/cx'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import { SessionDetailDialog } from '@pages/hola/sessions/SessionDetailDialog'
import { SessionPreviewDialog } from '@pages/hola/sessions/SessionPreviewDialog'
import styles from '@pages/hola/hola.module.css'

const PAGE_SIZE = 20
const ALL = '__all'

const SEARCH_FIELDS: Array<{ value: SessionSearchField; label: string }> = [
  { value: 'all', label: '全部类目' },
  { value: 'title', label: '会话标题' },
  { value: 'user', label: '用户邮箱/名称' },
  { value: 'sessionId', label: '会话 ID' },
  { value: 'model', label: '模型' },
]

/** 会话日志页：按搜索类目检索跨用户会话，并打开详情与对话预览。 */
export function SessionLogs(props: { token: string }): ReactElement {
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const query = params.get('query')?.trim() ?? ''
  const rawSearchField = params.get('searchField')
  const searchField: SessionSearchField =
    rawSearchField === 'title' ||
    rawSearchField === 'user' ||
    rawSearchField === 'sessionId' ||
    rawSearchField === 'model' ||
    rawSearchField === 'all'
      ? rawSearchField
      : 'all'
  const rawStatus = params.get('status')
  const status: 'all' | 'active' | 'archived' =
    rawStatus === 'active' || rawStatus === 'archived' ? rawStatus : 'all'
  const operatorId = params.get('operatorId') ?? ALL
  const page = pageParam(params)
  const [sessions, setSessions] = useState<AdminSessionItem[]>([])
  const [operators, setOperators] = useState<OperatorItem[]>([])
  const [total, setTotal] = useState(0)
  const [input, setInput] = useState(query)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)

  useEffect(() => {
    setInput(query)
  }, [query])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (input.trim() !== query) {
        updateQuery({ query: input.trim() === '' ? undefined : input.trim(), page: undefined })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [input, query])

  useEffect(() => {
    let cancelled = false
    api
      .listOperators(props.token, { page: 1, pageSize: 100 })
      .then((result) => {
        if (!cancelled) setOperators(result.items)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [props.token])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    api
      .listSessions(props.token, {
        query: query === '' ? undefined : query,
        searchField,
        status: status === 'all' ? undefined : status,
        operatorId: operatorId === ALL ? undefined : operatorId,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((result) => {
        if (cancelled) return
        setSessions(result.items)
        setTotal(result.total)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, query, searchField, status, operatorId, page, reloadKey])

  return (
    <Card>
      <CardContent className={styles.pageBody}>
        <div className={styles.toolbar}>
          <Select
            value={searchField}
            onValueChange={(value) => updateQuery({ searchField: String(value), page: undefined })}
          >
            <SelectTrigger className={styles.filterSelect} data-testid="session-search-field">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SEARCH_FIELDS.map((field) => (
                <SelectItem key={field.value} value={field.value}>
                  {field.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <Input
              id="session-log-search"
              className={styles.searchInput}
              placeholder="输入关键词搜索"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <Select
            value={status}
            onValueChange={(value: 'all' | 'active' | 'archived') =>
              updateQuery({ status: value, page: undefined })
            }
          >
            <SelectTrigger className={styles.filterSelect}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="active">进行中</SelectItem>
              <SelectItem value="archived">已归档</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={operatorId}
            onValueChange={(value) =>
              updateQuery({
                operatorId: value === ALL ? undefined : String(value),
                page: undefined,
              })
            }
          >
            <SelectTrigger className={styles.wideSelect} data-testid="session-operator-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>全部运营商</SelectItem>
              {operators.map((operator) => (
                <SelectItem key={operator.id} value={operator.id}>
                  {operator.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
              <TableHead>会话</TableHead>
              <TableHead>用户</TableHead>
              <TableHead>运营商</TableHead>
              <TableHead>状态</TableHead>
              <TableHead align="right">消息数</TableHead>
              <TableHead>模型</TableHead>
              <TableHead>更新时间</TableHead>
              <TableHead align="right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className={styles.empty}>
                  {busy ? '加载中…' : '没有匹配的会话'}
                </TableCell>
              </TableRow>
            ) : (
              sessions.map((session) => (
                <TableRow key={session.id} data-testid="manager-session-row">
                  <TableCell>
                    <div className={styles.truncate}>{session.title}</div>
                    <div className={styles.mono}>{session.id}</div>
                  </TableCell>
                  <TableCell>
                    <div>{session.ownerName}</div>
                    <div className={styles.mono}>{session.ownerEmail}</div>
                  </TableCell>
                  <TableCell>{session.operatorName ?? '未归属'}</TableCell>
                  <TableCell>
                    <Badge variant={session.status === 'active' ? 'success' : 'secondary'}>
                      {session.status === 'active' ? '进行中' : '已归档'}
                    </Badge>
                  </TableCell>
                  <TableCell align="right" numeric>
                    {session.messageCount}
                  </TableCell>
                  <TableCell className={styles.mono}>{session.model ?? '—'}</TableCell>
                  <TableCell className={styles.time}>{formatDate(session.updatedAt)}</TableCell>
                  <TableCell align="right">
                    <div className={styles.actions}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDetailId(session.id)}
                        data-testid="session-log-detail"
                      >
                        详情
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPreviewId(session.id)}
                        data-testid="session-log-preview"
                      >
                        预览
                      </Button>
                    </div>
                  </TableCell>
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

      <SessionDetailDialog
        token={props.token}
        sessionId={detailId}
        onOpenChange={(open) => {
          if (!open) setDetailId(null)
        }}
      />
      <SessionPreviewDialog
        token={props.token}
        sessionId={previewId}
        onOpenChange={(open) => {
          if (!open) setPreviewId(null)
        }}
      />
    </Card>
  )
}
