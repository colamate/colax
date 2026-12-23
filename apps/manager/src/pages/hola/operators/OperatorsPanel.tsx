/**
 * @name OperatorsPanel.tsx
 * @description 运营商管理页（Ant Design Table/Modal/Form/Popconfirm）：检索、新建、编辑、启停与删除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { TableProps } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import { pageParam, updateQuery, useManagerLocation } from '@common/config/router'
import { api } from '@widget/api/api'
import type { OperatorItem } from '@widget/api/interface/hola'
import { describe } from '@widget/lib/describe-error'
import { formatDate } from '@widget/lib/format-date'
import {
  EMPTY_OPERATOR_FORM,
  toOperatorDraft,
  toOperatorForm,
  toOperatorPatch,
  validateOperatorForm,
  type OperatorFormValues,
} from '@pages/hola/operators/operator-form'

const PAGE_SIZE = 20

/** 运营商管理页：列表检索、新建、编辑、启停与删除。 */
export function OperatorsPanel(props: { token: string }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const location = useManagerLocation()
  const params = new URLSearchParams(location.search)
  const query = params.get('query')?.trim() ?? ''
  const rawStatus = params.get('status')
  const status: 'all' | 'active' | 'disabled' =
    rawStatus === 'active' || rawStatus === 'disabled' ? rawStatus : 'all'
  const page = pageParam(params)
  const [operators, setOperators] = useState<OperatorItem[]>([])
  const [total, setTotal] = useState(0)
  const [input, setInput] = useState(query)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<OperatorItem | null>(null)
  const [form, setForm] = useState<OperatorFormValues>(EMPTY_OPERATOR_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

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
    setBusy(true)
    api
      .listOperators(props.token, {
        query: query === '' ? undefined : query,
        status: status === 'all' ? undefined : status,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((result) => {
        if (cancelled) return
        setOperators(result.items)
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
  }, [props.token, query, status, page, reloadKey])

  const refresh = (): void => setReloadKey((value) => value + 1)

  const openCreate = (): void => {
    setEditing(null)
    setForm(EMPTY_OPERATOR_FORM)
    setFormError(null)
    setDialogOpen(true)
  }

  const openEdit = (item: OperatorItem): void => {
    setEditing(item)
    setForm(toOperatorForm(item))
    setFormError(null)
    setDialogOpen(true)
  }

  const submit = async (): Promise<void> => {
    const validation = validateOperatorForm(form)
    if (validation !== null) {
      setFormError(validation)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      if (editing === null) {
        await api.createOperator(props.token, toOperatorDraft(form))
        messageApi.success('运营商已创建')
      } else {
        await api.updateOperator(props.token, editing.id, toOperatorPatch(form))
        messageApi.success('运营商已更新')
      }
      setDialogOpen(false)
      refresh()
    } catch (caught) {
      setFormError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (item: OperatorItem): Promise<void> => {
    const next = item.status === 'active' ? 'disabled' : 'active'
    try {
      await api.updateOperator(props.token, item.id, { status: next })
      messageApi.success(`已${next === 'active' ? '启用' : '停用'} ${item.name}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const remove = async (item: OperatorItem): Promise<void> => {
    setBusy(true)
    try {
      await api.deleteOperator(props.token, item.id)
      messageApi.success('运营商已删除，关联用户已解除归属')
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const columns: TableProps<OperatorItem>['columns'] = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (value: string, item) => (
        <div>
          <div>{value}</div>
          {item.description !== null && (
            <Typography.Text type="secondary">{item.description}</Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: '编码',
      dataIndex: 'code',
      key: 'code',
      render: (value: string) => <Typography.Text code>{value}</Typography.Text>,
    },
    {
      title: '联系人',
      key: 'contact',
      render: (_, item) => (
        <div>
          <div>{item.contactName ?? '—'}</div>
          {item.contactEmail !== null && (
            <Typography.Text code>{item.contactEmail}</Typography.Text>
          )}
        </div>
      ),
    },
    { title: '关联用户', dataIndex: 'userCount', key: 'userCount', align: 'right' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: OperatorItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'default'}>
          {value === 'active' ? '启用' : '停用'}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string) => (
        <Typography.Text type="secondary">{formatDate(value)}</Typography.Text>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      align: 'right',
      render: (_, item) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(item)}>
            编辑
          </Button>
          <Button type="link" size="small" onClick={() => void toggleStatus(item)}>
            {item.status === 'active' ? '停用' : '启用'}
          </Button>
          <Popconfirm
            title="删除这个运营商？"
            description="删除后，关联的 Hola 用户会保留但变为「未归属运营商」。"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => void remove(item)}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <Card>
      <Flex vertical gap={16}>
        <Flex wrap gap={8} align="center">
          <Input
            id="operator-search"
            allowClear
            prefix={<SearchOutlined />}
            style={{ width: 260 }}
            placeholder="搜索名称、编码或联系人"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Select<'all' | 'active' | 'disabled'>
            value={status}
            style={{ width: 150 }}
            onChange={(value) => updateQuery({ status: value, page: undefined })}
            options={[
              { value: 'all', label: '全部状态' },
              { value: 'active', label: '启用' },
              { value: 'disabled', label: '停用' },
            ]}
          />
          <Button icon={<ReloadOutlined />} loading={busy} onClick={refresh}>
            刷新
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            data-testid="operator-create"
            onClick={openCreate}
          >
            新建运营商
          </Button>
        </Flex>

        {error !== null && (
          <Alert type="error" showIcon title={error} closable={{ onClose: () => setError(null) }} />
        )}

        <Table<OperatorItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={columns}
          dataSource={operators}
          scroll={{ x: 'max-content' }}
          onRow={() => ({ 'data-testid': 'operator-row' }) as React.HTMLAttributes<HTMLElement>}
          locale={{ emptyText: busy ? '加载中…' : '暂无运营商，点击「新建运营商」创建' }}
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

      <Modal
        open={dialogOpen}
        title={editing === null ? '新建运营商' : '编辑运营商'}
        onCancel={() => setDialogOpen(false)}
        footer={null}
        destroyOnHidden
        width={672}
      >
        <div data-testid="operator-dialog">
          <Form layout="vertical" onFinish={() => void submit()}>
            <Flex gap={16} wrap>
              <Form.Item label="编码" htmlFor="operator-code" style={{ flex: 1, minWidth: 200 }}>
                <Input
                  id="operator-code"
                  value={form.code}
                  placeholder="例如 east_china"
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              </Form.Item>
              <Form.Item label="名称" htmlFor="operator-name" style={{ flex: 1, minWidth: 200 }}>
                <Input
                  id="operator-name"
                  value={form.name}
                  placeholder="例如 华东运营商"
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </Form.Item>
            </Flex>
            <Flex gap={16} wrap>
              <Form.Item
                label="联系人"
                htmlFor="operator-contact-name"
                style={{ flex: 1, minWidth: 180 }}
              >
                <Input
                  id="operator-contact-name"
                  value={form.contactName}
                  onChange={(event) => setForm({ ...form, contactName: event.target.value })}
                />
              </Form.Item>
              <Form.Item
                label="联系邮箱"
                htmlFor="operator-contact-email"
                style={{ flex: 1, minWidth: 180 }}
              >
                <Input
                  id="operator-contact-email"
                  value={form.contactEmail}
                  onChange={(event) => setForm({ ...form, contactEmail: event.target.value })}
                />
              </Form.Item>
              <Form.Item
                label="联系电话"
                htmlFor="operator-contact-phone"
                style={{ flex: 1, minWidth: 180 }}
              >
                <Input
                  id="operator-contact-phone"
                  value={form.contactPhone}
                  onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
                />
              </Form.Item>
            </Flex>
            <Form.Item label="说明" htmlFor="operator-description">
              <Input.TextArea
                id="operator-description"
                rows={3}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Form.Item>
            <Form.Item label="状态">
              <Select<'active' | 'disabled'>
                value={form.status}
                onChange={(value) => setForm({ ...form, status: value })}
                options={[
                  { value: 'active', label: '启用' },
                  { value: 'disabled', label: '停用' },
                ]}
              />
            </Form.Item>
            {formError !== null && (
              <Form.Item>
                <Alert type="error" showIcon title={formError} />
              </Form.Item>
            )}
            <Flex justify="flex-end" gap={8}>
              <Button onClick={() => setDialogOpen(false)}>取消</Button>
              <Button type="primary" htmlType="submit" loading={saving} data-testid="operator-save">
                保存
              </Button>
            </Flex>
          </Form>
        </div>
      </Modal>
    </Card>
  )
}
