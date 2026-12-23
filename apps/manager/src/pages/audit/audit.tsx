/**
 * @name audit.tsx
 * @description 审计日志（Ant Design Table）：按操作前缀筛选管理端写操作记录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Flex, Input, Table, Tag } from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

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
      title: '时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string) => <span className={styles.time}>{formatDate(value)}</span>,
    },
    {
      title: '操作者',
      key: 'actor',
      render: (_, log) => (
        <div>
          <Tag>{log.actorKind}</Tag>
          <div className={styles.mono}>{log.actorId ?? '—'}</div>
        </div>
      ),
    },
    {
      title: '操作',
      dataIndex: 'action',
      key: 'action',
      render: (value: string) => <span className={styles.mono}>{value}</span>,
    },
    {
      title: '对象',
      key: 'target',
      render: (_, log) => (
        <div>
          <div>{log.targetKind ?? '—'}</div>
          <div className={styles.mono}>{log.targetId ?? '—'}</div>
        </div>
      ),
    },
    {
      title: '详情',
      dataIndex: 'metadata',
      key: 'metadata',
      render: (value: Record<string, unknown> | null) => (
        <code className={styles.code}>{value === null ? '—' : JSON.stringify(value)}</code>
      ),
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      key: 'ip',
      render: (value: string | null) => <span className={styles.mono}>{value ?? '—'}</span>,
    },
  ]

  return (
    <Card>
      <Flex vertical gap={16}>
        <Flex wrap gap={8} align="center">
          <Input
            id="audit-action"
            name="audit-action"
            allowClear
            prefix={<SearchOutlined />}
            className={styles.searchInput}
            placeholder="按操作筛选，例如 user.status.update"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Button
            icon={<ReloadOutlined />}
            loading={busy}
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新
          </Button>
        </Flex>

        {error !== null && (
          <Alert type="error" showIcon title={error} closable={{ onClose: () => setError(null) }} />
        )}

        <Table<AuditItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={columns}
          dataSource={logs}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: busy ? '加载中…' : '没有匹配的审计日志' }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            showTotal: (count) => `共 ${count} 条`,
            onChange: (next) => updateQuery({ page: next === 1 ? undefined : next }),
          }}
        />
      </Flex>
    </Card>
  )
}
