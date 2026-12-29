/**
 * @name OperatorsPanel.tsx
 * @description 运营商管理页（Ant Design Table/Modal/Form/Popconfirm）：检索、新建、编辑、启停与删除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  CheckCircleOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SearchOutlined,
  ShopOutlined,
  StopOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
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
import { useIsMobile, useMediaQuery } from '@widget/lib/use-media-query'
import { formatDate } from '@widget/lib/format-date'
import {
  EMPTY_OPERATOR_FORM,
  toOperatorDraft,
  toOperatorForm,
  toOperatorPatch,
  validateOperatorFields,
  type OperatorFormValues,
} from '@pages/hola/operators/operator-form'
import {
  columnTitle,
  PageToolbar,
  RetryAlert,
  SectionCard,
  TableEmpty,
} from '@widget/module/page-frame/pageFrame'
import styles from '@pages/hola/hola.module.css'

const PAGE_SIZE = 20

/** 运营商管理页：列表检索、新建、编辑、启停与删除。 */
export function OperatorsPanel(props: { token: string }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const mobile = useIsMobile()
  const compact = useMediaQuery('(max-width: 1023px)')
  const [formInstance] = Form.useForm()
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
  const fieldErrors = validateOperatorFields(form)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)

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
    setAttempted(false)
    setDialogOpen(true)
  }

  const openEdit = (item: OperatorItem): void => {
    setEditing(item)
    setForm(toOperatorForm(item))
    setFormError(null)
    setAttempted(false)
    setDialogOpen(true)
  }

  const submit = async (): Promise<void> => {
    if (
      fieldErrors.code !== undefined ||
      fieldErrors.name !== undefined ||
      fieldErrors.contactEmail !== undefined
    ) {
      setAttempted(true)
      setFormError(null)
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
    setPendingId(item.id)
    try {
      await api.updateOperator(props.token, item.id, { status: next })
      messageApi.success(`已${next === 'active' ? '启用' : '停用'} ${item.name}`)
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setPendingId(null)
    }
  }

  const remove = async (item: OperatorItem): Promise<void> => {
    setBusy(true)
    setPendingId(item.id)
    try {
      await api.deleteOperator(props.token, item.id)
      messageApi.success('运营商已删除，关联用户已解除归属')
      refresh()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
      setPendingId(null)
    }
  }

  const columns: TableProps<OperatorItem>['columns'] = [
    {
      title: columnTitle('名称'),
      dataIndex: 'name',
      key: 'name',
      width: 200,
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
      title: columnTitle('编码'),
      dataIndex: 'code',
      key: 'code',
      width: 150,
      render: (value: string) => (
        <Typography.Text code ellipsis>
          {value}
        </Typography.Text>
      ),
    },
    {
      title: columnTitle('联系人'),
      key: 'contact',
      width: 160,
      render: (_, item) => (
        <div>
          <div>{item.contactName ?? '—'}</div>
          {item.contactEmail !== null && (
            <Typography.Text code ellipsis>
              {item.contactEmail}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: columnTitle('关联用户'),
      dataIndex: 'userCount',
      key: 'userCount',
      width: 80,
      align: 'right',
    },
    {
      title: columnTitle('状态'),
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (value: OperatorItem['status']) => (
        <Tag color={value === 'active' ? 'success' : 'default'}>
          {value === 'active' ? '启用' : '停用'}
        </Tag>
      ),
    },
    {
      title: columnTitle('创建时间'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      render: (value: string) => (
        <Typography.Text type="secondary">{formatDate(value)}</Typography.Text>
      ),
    },
    {
      title: columnTitle('操作'),
      key: 'actions',
      width: mobile ? 132 : 200,
      fixed: 'right',
      align: 'right',
      render: (_, item) => {
        const toggleLabel = item.status === 'active' ? '停用' : '启用'
        return (
          <Space size={mobile ? 2 : 0}>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined aria-hidden="true" />}
              aria-label="编辑"
              title="编辑"
              onClick={() => openEdit(item)}
            >
              {!mobile && '编辑'}
            </Button>
            <Popconfirm
              title={`${toggleLabel}运营商「${item.name}」？`}
              description={
                item.status === 'active'
                  ? '停用后该运营商下的用户无法继续使用归属能力。'
                  : '启用后恢复该运营商的归属能力。'
              }
              okText={toggleLabel}
              cancelText="取消"
              onConfirm={() => void toggleStatus(item)}
            >
              <Button
                type="link"
                size="small"
                icon={
                  item.status === 'active' ? (
                    <StopOutlined aria-hidden="true" />
                  ) : (
                    <CheckCircleOutlined aria-hidden="true" />
                  )
                }
                aria-label={toggleLabel}
                title={toggleLabel}
                loading={pendingId === item.id}
              >
                {!mobile && toggleLabel}
              </Button>
            </Popconfirm>
            <Popconfirm
              title="删除这个运营商？"
              description="删除后，关联的 Hola 用户会保留但变为「未归属运营商」。"
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true, icon: <DeleteOutlined aria-hidden="true" /> }}
              cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
              onConfirm={() => void remove(item)}
            >
              <Button
                type="link"
                size="small"
                danger
                icon={<DeleteOutlined aria-hidden="true" />}
                aria-label="删除"
                title="删除"
                loading={pendingId === item.id}
              >
                {!mobile && '删除'}
              </Button>
            </Popconfirm>
          </Space>
        )
      },
    },
  ]

  const activeFilterCount = (query === '' ? 0 : 1) + (status === 'all' ? 0 : 1)
  const clearFilters = (): void => {
    updateQuery({ query: undefined, status: undefined, page: undefined })
  }

  return (
    <div className={styles.page} data-table-page>
      <PageToolbar
        collapsible
        activeFilterCount={activeFilterCount}
        filters={
          <>
            <Input
              id="operator-search"
              allowClear
              prefix={<SearchOutlined aria-hidden="true" />}
              style={{ width: 260 }}
              aria-label="搜索运营商名称、编码或联系人"
              placeholder="搜索名称、编码或联系人"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <Select<'all' | 'active' | 'disabled'>
              value={status}
              aria-label="按运营商状态筛选"
              style={{ width: 150 }}
              onChange={(value) => updateQuery({ status: value, page: undefined })}
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'active', label: '启用' },
                { value: 'disabled', label: '停用' },
              ]}
            />
          </>
        }
        actions={
          <>
            <Button icon={<ReloadOutlined aria-hidden="true" />} loading={busy} onClick={refresh}>
              刷新
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden="true" />}
              data-testid="operator-create"
              onClick={openCreate}
            >
              新建运营商
            </Button>
          </>
        }
      />

      {error !== null && (
        <RetryAlert message={error} onRetry={refresh} onClose={() => setError(null)} />
      )}

      <SectionCard
        icon={<ShopOutlined aria-hidden="true" />}
        title="运营商列表"
        meta={`共 ${total} 条`}
        fill
      >
        <Table<OperatorItem>
          rowKey="id"
          size="medium"
          loading={busy}
          columns={
            compact ? columns.filter((col) => col.key === 'name' || col.key === 'actions') : columns
          }
          dataSource={operators}
          scroll={{ x: compact ? 340 : 1010, y: 1 }}
          onRow={() => ({ 'data-testid': 'operator-row' }) as React.HTMLAttributes<HTMLElement>}
          locale={{
            emptyText: busy ? (
              '加载中…'
            ) : (
              <TableEmpty
                title="暂无运营商"
                hint={
                  activeFilterCount > 0
                    ? '尝试调整或清空筛选条件'
                    : '点击右上角「新建运营商」开始配置'
                }
                action={
                  activeFilterCount > 0 ? (
                    <Button size="small" onClick={clearFilters}>
                      清空筛选
                    </Button>
                  ) : (
                    <Button size="small" onClick={openCreate}>
                      新建运营商
                    </Button>
                  )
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

      <Modal
        open={dialogOpen}
        title={editing === null ? '新建运营商' : '编辑运营商'}
        onCancel={() => {
          setAttempted(false)
          setDialogOpen(false)
        }}
        cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
        destroyOnHidden
        width={672}
        footer={
          <Flex justify="flex-end" gap={8}>
            <Button
              icon={<CloseOutlined aria-hidden="true" />}
              onClick={() => setDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined aria-hidden="true" />}
              loading={saving}
              data-testid="operator-save"
              onClick={() => formInstance.submit()}
            >
              保存
            </Button>
          </Flex>
        }
      >
        <div data-testid="operator-dialog">
          <Form
            form={formInstance}
            layout="vertical"
            onFinish={() => {
              setAttempted(true)
              void submit()
            }}
          >
            <Flex gap={16} wrap>
              <Form.Item
                label="编码"
                htmlFor="operator-code"
                validateStatus={attempted && fieldErrors.code !== undefined ? 'error' : undefined}
                help={attempted ? fieldErrors.code : undefined}
                style={{ flex: 1, minWidth: 200 }}
              >
                <Input
                  id="operator-code"
                  value={form.code}
                  placeholder="例如 east_china"
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              </Form.Item>
              <Form.Item
                label="名称"
                htmlFor="operator-name"
                validateStatus={attempted && fieldErrors.name !== undefined ? 'error' : undefined}
                help={attempted ? fieldErrors.name : undefined}
                style={{ flex: 1, minWidth: 200 }}
              >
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
                validateStatus={
                  attempted && fieldErrors.contactEmail !== undefined ? 'error' : undefined
                }
                help={attempted ? fieldErrors.contactEmail : undefined}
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
          </Form>
        </div>
      </Modal>
    </div>
  )
}
