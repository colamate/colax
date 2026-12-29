/**
 * @name audit.tsx
 * @description 审计日志（Ant Design Table）：按操作前缀筛选管理端写操作记录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AuditOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Input, Table, Tag } from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { AuditItem } from '@widget/api/interface/audit'
import { formatDate } from '@widget/lib/format-date'
import { useMediaQuery } from '@widget/lib/use-media-query'
import {
  columnTitle,
  PageToolbar,
  RetryAlert,
  SectionCard,
  TableEmpty,
} from '@widget/module/page-frame/pageFrame'
import styles from '@pages/audit/audit.module.css'

const PAGE_SIZE = 20

/** 审计日志：按操作前缀筛选管理端写操作记录。 */
export function Audit(props: { token: string }): ReactElement {
  const compact = useMediaQuery('(max-width: 1023px)')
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
        if (cancelled) return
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
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, action, page, reloadKey])

  const columns: TableProps<AuditItem>['columns'] = [
    {
      title: columnTitle('时间'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (value: string) => <span className={styles.time}>{formatDate(value)}</span>,
    },
    {
      title: columnTitle('操作者'),
      key: 'actor',
      width: 160,
      render: (_, log) => (
        <div>
          <Tag>{log.actorKind}</Tag>
          <div className={styles.mono}>{log.actorId ?? '—'}</div>
        </div>
      ),
    },
    {
      title: columnTitle('操作'),
      dataIndex: 'action',
      key: 'action',
      width: 180,
      render: (value: string) => <span className={styles.mono}>{value}</span>,
    },
    {
      title: columnTitle('对象'),
      key: 'target',
      width: 160,
      render: (_, log) => (
        <div>
          <div>{log.targetKind ?? '—'}</div>
          <div className={styles.mono}>{log.targetId ?? '—'}</div>
        </div>
      ),
    },
    {
      title: columnTitle('详情'),
      dataIndex: 'metadata',
      key: 'metadata',
      width: 300,
      render: (value: Record<string, unknown> | null) => (
        <code className={styles.code}>{value === null ? '—' : JSON.stringify(value)}</code>
      ),
    },
    {
      title: columnTitle('IP'),
      dataIndex: 'ip',
      key: 'ip',
      width: 120,
      render: (value: string | null) => <span className={styles.mono}>{value ?? '—'}</span>,
    },
  ]

  const activeFilterCount = action === '' ? 0 : 1
  const clearFilters = (): void => {
    updateQuery({ action: undefined, page: undefined })
  }

  return (
    <div className={styles.page} data-table-page>
      <PageToolbar
        collapsible
        activeFilterCount={activeFilterCount}
        filters={
          <Input
            id="audit-action"
            name="audit-action"
            allowClear
            prefix={<SearchOutlined aria-hidden="true" />}
            className={styles.searchInput}
            aria-label="按操作筛选审计日志"
            placeholder="按操作筛选，例如 user.status.update"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
        }
        actions={
          <Button
            type="primary"
            icon={<ReloadOutlined aria-hidden="true" />}
            loading={busy}
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新日志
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
        icon={<AuditOutlined aria-hidden="true" />}
        title="操作记录"
        meta={`共 ${total} 条`}
        fill
      >
        <Table<AuditItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={
            compact
              ? columns.filter((col) => col.key === 'createdAt' || col.key === 'action')
              : columns
          }
          dataSource={logs}
          scroll={{ x: compact ? 340 : 1070, y: 1 }}
          locale={{
            emptyText: busy ? (
              '加载中…'
            ) : (
              <TableEmpty
                title="没有匹配的审计日志"
                hint={activeFilterCount > 0 ? '尝试调整或清空操作筛选' : '暂无审计日志'}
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
    </div>
  )
}
