/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useState } from 'react'
import { Alert, Button, Input, Space, Table, Tag, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import './Audit.css'

import { api, type AuditItem } from '../../widgets/apis/client'
import { formatDate } from '../../widgets/libs/format-date'

const PAGE_SIZE = 20

export function Audit(props: { token: string }) {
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

  const columns: TableColumnsType<AuditItem> = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      width: 160,
      render: (value: string) => (
        <Typography.Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
          {formatDate(value)}
        </Typography.Text>
      ),
    },
    {
      title: '操作者',
      dataIndex: 'actorKind',
      width: 200,
      render: (value: string, record) => (
        <div>
          <Tag variant="filled">{value}</Tag>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12, wordBreak: 'break-all' }}>
              {record.actorId ?? '—'}
            </Typography.Text>
          </div>
        </div>
      ),
    },
    {
      title: '操作',
      dataIndex: 'action',
      width: 150,
      render: (value: string) => (
        <Typography.Text code style={{ whiteSpace: 'nowrap' }}>
          {value}
        </Typography.Text>
      ),
    },
    {
      title: '对象',
      key: 'target',
      width: 190,
      render: (_, record) => (
        <div>
          <div>{record.targetKind ?? '—'}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12, wordBreak: 'break-all' }}>
            {record.targetId ?? '—'}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: '详情',
      dataIndex: 'metadata',
      render: (value: Record<string, unknown> | null) => (
        <Typography.Text
          code
          style={{
            display: 'block',
            maxWidth: 320,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}
        >
          {value === null ? '—' : JSON.stringify(value)}
        </Typography.Text>
      ),
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      width: 120,
      render: (value: string | null) => (
        <Typography.Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
          {value ?? '—'}
        </Typography.Text>
      ),
    },
  ]

  return (
    <div className="panel-card">
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          id="audit-action"
          name="audit-action"
          allowClear
          placeholder="按操作筛选，例如 user.status.update"
          value={input}
          onChange={(event) => {
            setInput(event.target.value)
            setPage(1)
          }}
          style={{ width: 320 }}
        />
        <Button icon={<ReloadOutlined />} loading={busy} onClick={() => setReloadKey((v) => v + 1)}>
          刷新
        </Button>
      </Space>

      {error !== null && (
        <Alert
          type="error"
          showIcon
          message={error}
          closable
          onClose={() => setError(null)}
          style={{ marginBottom: 16 }}
        />
      )}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={logs}
        loading={busy}
        scroll={{ x: 1000 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total,
          showSizeChanger: false,
          onChange: setPage,
        }}
      />
    </div>
  )
}
