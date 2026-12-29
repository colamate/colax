/**
 * @name SessionDetailDialog.tsx
 * @description 会话详情弹窗（Ant Design Modal/Descriptions）：归属、模型、目录与统计。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined } from '@ant-design/icons'
import { Alert, Button, Descriptions, Modal, Tag } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { api } from '@widget/api/api'
import type { AdminSessionDetail } from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import styles from '@pages/hola/sessions/SessionDetailDialog.module.css'

/** 会话详情弹窗：展示会话归属、模型、目录与事件/消息计数。 */
export function SessionDetailDialog(props: {
  token: string
  sessionId: string | null
  onOpenChange: (open: boolean) => void
}): ReactElement {
  const [detail, setDetail] = useState<AdminSessionDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.sessionId === null) {
      setDetail(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    api
      .getSession(props.token, props.sessionId)
      .then((result) => {
        if (cancelled) return
        setDetail(result)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [props.token, props.sessionId])

  return (
    <Modal
      open={props.sessionId !== null}
      title="会话详情"
      width={760}
      loading={loading && detail === null}
      onCancel={() => props.onOpenChange(false)}
      footer={
        <Button
          icon={<CloseOutlined aria-hidden="true" />}
          onClick={() => props.onOpenChange(false)}
        >
          关闭
        </Button>
      }
      cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
    >
      <div data-testid="manager-session-detail" className={styles.content}>
        {error !== null && <Alert type="error" showIcon title={error} />}
        {detail !== null && (
          <>
            <div className={styles.summary}>
              <div className={styles.titleRow}>
                <span className={styles.sessionTitle}>{detail.title}</span>
                <Tag color={detail.status === 'active' ? 'success' : 'default'}>
                  {detail.status === 'active' ? '进行中' : '已归档'}
                </Tag>
              </div>
              <span className={styles.sessionId} title={detail.id}>
                {detail.id}
              </span>
            </div>

            <div className={styles.stats}>
              {[
                { label: '消息数', value: detail.messageCount },
                { label: '事件总数', value: detail.eventCount },
                { label: '附件索引', value: detail.attachmentCount },
                { label: '上传文件', value: detail.fileCount },
              ].map((stat) => (
                <div key={stat.label} className={styles.stat}>
                  <span className={styles.statValue}>{stat.value}</span>
                  <span className={styles.statLabel}>{stat.label}</span>
                </div>
              ))}
            </div>

            <Descriptions
              className={styles.descriptions}
              size="small"
              column={{ xs: 1, sm: 2 }}
              items={[
                {
                  key: 'owner',
                  label: '用户',
                  children: (
                    <div className={styles.owner}>
                      <span>{detail.ownerName}</span>
                      <span className={styles.muted}>{detail.ownerEmail}</span>
                    </div>
                  ),
                },
                {
                  key: 'operator',
                  label: '运营商',
                  children: detail.operatorName ?? '未归属运营商',
                },
                {
                  key: 'model',
                  label: '模型',
                  children: <span className={styles.mono}>{detail.model ?? '跟随默认模型'}</span>,
                },
                { key: 'provider', label: '供应商类型', children: detail.providerKind ?? '—' },
                {
                  key: 'created',
                  label: '创建时间',
                  children: <span className={styles.time}>{formatDate(detail.createdAt)}</span>,
                },
                {
                  key: 'updated',
                  label: '更新时间',
                  children: <span className={styles.time}>{formatDate(detail.updatedAt)}</span>,
                },
                {
                  key: 'lastMessage',
                  label: '最后消息时间',
                  children: (
                    <span className={styles.time}>
                      {detail.lastMessageAt === null ? '—' : formatDate(detail.lastMessageAt)}
                    </span>
                  ),
                },
              ]}
            />

            <div className={styles.workspace}>
              <span className={styles.workspaceLabel}>工作目录</span>
              <span className={styles.path} title={detail.workspaceDir ?? undefined}>
                {detail.workspaceDir ?? '—'}
              </span>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
