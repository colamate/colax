/**
 * @name UserDetailDialog.tsx
 * @description 用户详情弹窗（Ant Design Modal/Descriptions/Select）：资料、会话概览与运营商归属。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined, SaveOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Descriptions, Flex, Modal, Select, Tag } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { api } from '@widget/api/api'
import type { OperatorItem } from '@widget/api/interface/hola'
import type { UserDetail } from '@widget/api/interface/users'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'

const UNASSIGNED = '__none'

/** 用户详情弹窗（Ant Design Modal/Descriptions/Select）：资料、会话概览与运营商归属。 */
export function UserDetailDialog(props: {
  token: string
  userId: string | null
  operators: readonly OperatorItem[]
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [operatorId, setOperatorId] = useState(UNASSIGNED)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.userId === null) {
      setDetail(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    api
      .getUser(props.token, props.userId)
      .then((result) => {
        if (cancelled) return
        setDetail(result)
        setOperatorId(result.operatorId ?? UNASSIGNED)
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
  }, [props.token, props.userId])

  const saveOperator = async (): Promise<void> => {
    if (detail === null) return
    setSaving(true)
    setError(null)
    try {
      const updated = await api.setUserOperator(
        props.token,
        detail.id,
        operatorId === UNASSIGNED ? null : operatorId,
      )
      setDetail(updated)
      messageApi.success('运营商归属已更新')
      props.onSaved()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={props.userId !== null}
      title="用户详情"
      width={720}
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
      <div data-testid="user-detail-dialog">
        {error !== null && <p className="ant-typography ant-typography-danger">{error}</p>}
        {detail !== null && (
          <Flex vertical gap={16}>
            <Descriptions
              size="medium"
              column={{ xs: 1, sm: 2 }}
              items={[
                { key: 'name', label: '显示名称', children: detail.displayName },
                { key: 'email', label: '邮箱', children: detail.email },
                {
                  key: 'id',
                  label: '用户 ID',
                  children: <span style={{ fontFamily: 'var(--font-mono)' }}>{detail.id}</span>,
                },
                {
                  key: 'status',
                  label: '状态',
                  children: (
                    <Tag color={detail.status === 'active' ? 'success' : 'error'}>
                      {detail.status === 'active' ? '正常' : '黑名单'}
                    </Tag>
                  ),
                },
                {
                  key: 'roles',
                  label: '角色',
                  children: detail.roles.length === 0 ? '无' : detail.roles.join('、'),
                },
                { key: 'sessions', label: '会话数', children: detail.sessionCount },
                { key: 'created', label: '注册时间', children: formatDate(detail.createdAt) },
                {
                  key: 'login',
                  label: '最近登录',
                  children: detail.lastLoginAt === null ? '—' : formatDate(detail.lastLoginAt),
                },
                {
                  key: 'lastSession',
                  label: '最近会话',
                  children: detail.lastSessionAt === null ? '—' : formatDate(detail.lastSessionAt),
                },
              ]}
            />
            <Flex vertical gap={8}>
              <span>所属运营商</span>
              <Flex gap={8}>
                <div data-testid="user-operator-select" style={{ flex: 1 }}>
                  <Select
                    value={operatorId}
                    aria-label="所属运营商"
                    style={{ width: '100%' }}
                    onChange={(value) => setOperatorId(String(value))}
                    options={[
                      { value: UNASSIGNED, label: '未归属运营商' },
                      ...props.operators.map((operator) => ({
                        value: operator.id,
                        label: `${operator.name} · ${operator.code}`,
                      })),
                    ]}
                  />
                </div>
                <Button
                  type="primary"
                  icon={<SaveOutlined aria-hidden="true" />}
                  loading={saving}
                  data-testid="user-operator-save"
                  onClick={() => void saveOperator()}
                >
                  保存归属
                </Button>
              </Flex>
            </Flex>
          </Flex>
        )}
      </div>
    </Modal>
  )
}
