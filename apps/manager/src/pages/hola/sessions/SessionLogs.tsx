/**
 * @name SessionLogs.tsx
 * @description 会话日志页（Ant Design Table/Select/Modal）：检索跨用户会话、详情与预览。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  EyeOutlined,
  FileTextOutlined,
  MessageOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { Button, Input, Select, Space, Table, Tag } from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { AdminSessionItem, OperatorItem, SessionSearchField } from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { useIsMobile, useMediaQuery } from '@widget/lib/use-media-query'
import { formatDate } from '@widget/lib/format-date'
import { SessionDetailDialog } from '@pages/hola/sessions/SessionDetailDialog'
import { SessionPreviewDialog } from '@pages/hola/sessions/SessionPreviewDialog'
import {
  columnTitle,
  PageToolbar,
  RetryAlert,
  SectionCard,
  TableEmpty,
} from '@widget/module/page-frame/pageFrame'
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

const STATUS_OPTIONS = [
  { value: 'all', label: '全部状态' },
  { value: 'active', label: '进行中' },
  { value: 'archived', label: '已归档' },
]

/** 会话日志页：按搜索类目检索跨用户会话，并打开详情与对话预览。 */
export function SessionLogs(props: { token: string }): ReactElement {
  const mobile = useIsMobile()
  const compact = useMediaQuery('(max-width: 1023px)')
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

  const columns: TableProps<AdminSessionItem>['columns'] = [
    {
      title: columnTitle('会话'),
      key: 'session',
      width: 240,
      render: (_, session) => (
        <div>
          <div className={styles.cellNowrap} title={session.title}>
            {session.title}
          </div>
          <div className={styles.mono} title={session.id}>
            {session.id}
          </div>
        </div>
      ),
    },
    {
      title: columnTitle('用户'),
      key: 'owner',
      width: 180,
      render: (_, session) => (
        <div>
          <div>{session.ownerName}</div>
          <div className={styles.mono} title={session.ownerEmail}>
            {session.ownerEmail}
          </div>
        </div>
      ),
    },
    {
      title: columnTitle('运营商'),
      dataIndex: 'operatorName',
      key: 'operatorName',
      width: 80,
      render: (value: string | null) => value ?? '未归属',
    },
    {
      title: columnTitle('状态'),
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (value: AdminSessionItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'default'}>
          {value === 'active' ? '进行中' : '已归档'}
        </Tag>
      ),
    },
    {
      title: columnTitle('消息数'),
      dataIndex: 'messageCount',
      key: 'messageCount',
      width: 70,
      align: 'right',
    },
    {
      title: columnTitle('模型'),
      dataIndex: 'model',
      key: 'model',
      width: 140,
      render: (value: string | null) => <span className={styles.mono}>{value ?? '—'}</span>,
    },
    {
      title: columnTitle('更新时间'),
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 140,
      render: (value: string) => <span className={styles.time}>{formatDate(value)}</span>,
    },
    {
      title: columnTitle('操作'),
      key: 'actions',
      width: mobile ? 96 : 120,
      fixed: 'right',
      align: 'right',
      render: (_, session) => (
        <Space size={mobile ? 2 : 0}>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined aria-hidden="true" />}
            aria-label="详情"
            title="详情"
            data-testid="session-log-detail"
            onClick={() => setDetailId(session.id)}
          >
            {!mobile && '详情'}
          </Button>
          <Button
            type="link"
            size="small"
            icon={<MessageOutlined aria-hidden="true" />}
            aria-label="预览"
            title="预览"
            data-testid="session-log-preview"
            onClick={() => setPreviewId(session.id)}
          >
            {!mobile && '预览'}
          </Button>
        </Space>
      ),
    },
  ]

  const activeFilterCount =
    (searchField === 'all' ? 0 : 1) +
    (query === '' ? 0 : 1) +
    (status === 'all' ? 0 : 1) +
    (operatorId === ALL ? 0 : 1)
  const clearFilters = (): void => {
    updateQuery({
      query: undefined,
      searchField: undefined,
      status: undefined,
      operatorId: undefined,
      page: undefined,
    })
  }

  return (
    <div className={styles.page} data-table-page>
      <PageToolbar
        collapsible
        activeFilterCount={activeFilterCount}
        filters={
          <>
            <div data-testid="session-search-field" className={styles.logSearchField}>
              <Select<SessionSearchField>
                value={searchField}
                aria-label="会话搜索类目"
                className={styles.logSearchFieldSelect}
                onChange={(value) => updateQuery({ searchField: value, page: undefined })}
                options={SEARCH_FIELDS}
              />
            </div>
            <Input
              id="session-log-search"
              allowClear
              prefix={<SearchOutlined aria-hidden="true" />}
              className={styles.logSearchInput}
              aria-label="搜索会话关键词"
              placeholder="输入关键词搜索"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <Select
              value={status}
              aria-label="按会话状态筛选"
              className={styles.logStatusSelect}
              onChange={(value) => updateQuery({ status: value, page: undefined })}
              options={STATUS_OPTIONS}
            />
            <div data-testid="session-operator-filter" className={styles.logOperatorField}>
              <Select
                value={operatorId}
                aria-label="按运营商筛选会话"
                className={styles.logOperatorSelect}
                onChange={(value) =>
                  updateQuery({
                    operatorId: value === ALL ? undefined : String(value),
                    page: undefined,
                  })
                }
                options={[
                  { value: ALL, label: '全部运营商' },
                  ...operators.map((operator) => ({
                    value: operator.id,
                    label: operator.name,
                  })),
                ]}
              />
            </div>
          </>
        }
        actions={
          <Button
            type="primary"
            icon={<ReloadOutlined aria-hidden="true" />}
            loading={busy}
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新列表
          </Button>
        }
      />

      {error !== null && (
        <RetryAlert
          message={error}
          onRetry={() => setReloadKey((value) => value + 1)}
          onClose={() => setError(null)}
        />
      )}

      <SectionCard
        icon={<FileTextOutlined aria-hidden="true" />}
        title="会话记录"
        meta={`共 ${total} 条`}
        fill
      >
        <Table<AdminSessionItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={
            compact
              ? columns.filter((col) => col.key === 'session' || col.key === 'actions')
              : columns
          }
          dataSource={sessions}
          scroll={{ x: compact ? 340 : 1060, y: 1 }}
          onRow={() =>
            ({ 'data-testid': 'manager-session-row' }) as React.HTMLAttributes<HTMLElement>
          }
          locale={{
            emptyText: busy ? (
              '加载中…'
            ) : (
              <TableEmpty
                title="没有匹配的会话"
                hint={activeFilterCount > 0 ? '尝试调整或清空筛选条件' : '暂无会话记录'}
                action={
                  activeFilterCount > 0 ? (
                    <Button size="small" onClick={clearFilters}>
                      清空筛选
                    </Button>
                  ) : undefined
                }
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            showTotal: (count) => `共 ${count} 条`,
            onChange: (next) => updateQuery({ page: next === 1 ? undefined : next }),
          }}
        />
      </SectionCard>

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
    </div>
  )
}
