/**
 * @name RoleFormDialog.tsx
 * @description 角色新建/编辑弹窗（Ant Design Modal + Form）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined, SaveOutlined } from '@ant-design/icons'
import { Alert, Button, Flex, Form, Input, Modal, Select } from 'antd'
import { useEffect, useState, type ReactElement } from 'react'

import type { PermissionItem, RoleItem } from '@widget/api/interface/roles'
import type { RoleFormValues } from '@pages/permissions/interface/types'
import { validateRoleFields } from '@pages/permissions/lib/role-form'
import { RolePermissionPicker } from '@pages/permissions/components/RolePermissionPicker'

/**
 * 角色新建/编辑弹窗。
 *
 * @param props.open 是否显示
 * @param props.creating true 表示新建，false 表示编辑
 * @param props.editing 编辑中的角色；新建时为 null
 * @param props.form 受控表单值
 * @param props.permissions 权限目录
 * @param props.busy 提交中
 * @param props.error 当前错误文案
 * @param props.onFormChange 表单变化回调
 * @param props.onSubmit 表单提交回调
 * @param props.onClose 关闭回调
 * @returns 角色表单弹窗
 */
export function RoleFormDialog(props: {
  open: boolean
  creating: boolean
  editing: RoleItem | null
  form: RoleFormValues
  permissions: PermissionItem[]
  busy: boolean
  error: string | null
  onFormChange: (next: RoleFormValues) => void
  onSubmit: () => void
  onClose: () => void
}): ReactElement {
  const { form, onFormChange } = props
  const [formInstance] = Form.useForm()
  const [attempted, setAttempted] = useState(false)
  const fieldErrors = validateRoleFields(form)
  const readOnly = props.editing?.builtIn === true

  useEffect(() => {
    if (!props.open) setAttempted(false)
  }, [props.open])

  return (
    <Modal
      open={props.open}
      title={props.creating ? '新建角色' : `编辑角色 · ${props.editing?.code ?? ''}`}
      onCancel={props.onClose}
      cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
      destroyOnHidden
      width={672}
      footer={
        <Flex justify="flex-end" gap={8}>
          <Button icon={<CloseOutlined aria-hidden="true" />} onClick={props.onClose}>
            取消
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined aria-hidden="true" />}
            loading={props.busy}
            disabled={readOnly}
            onClick={() => formInstance.submit()}
          >
            保存
          </Button>
        </Flex>
      }
    >
      <Form
        form={formInstance}
        layout="vertical"
        onFinish={() => {
          setAttempted(true)
          if (fieldErrors.code !== undefined || fieldErrors.name !== undefined) return
          props.onSubmit()
        }}
      >
        <Flex gap={16} wrap>
          <Form.Item
            label="标识"
            htmlFor="role-code"
            validateStatus={attempted && fieldErrors.code !== undefined ? 'error' : undefined}
            help={attempted ? fieldErrors.code : undefined}
            style={{ flex: 1, minWidth: 220 }}
          >
            <Input
              id="role-code"
              value={form.code}
              disabled={!props.creating}
              onChange={(event) => onFormChange({ ...form, code: event.target.value })}
              placeholder="例如 content_editor"
              autoComplete="off"
            />
          </Form.Item>
          <Form.Item
            label="名称"
            htmlFor="role-name"
            validateStatus={attempted && fieldErrors.name !== undefined ? 'error' : undefined}
            help={attempted ? fieldErrors.name : undefined}
            style={{ flex: 1, minWidth: 220 }}
          >
            <Input
              id="role-name"
              value={form.name}
              disabled={readOnly}
              onChange={(event) => onFormChange({ ...form, name: event.target.value })}
              autoComplete="off"
            />
          </Form.Item>
        </Flex>
        <Form.Item label="说明" htmlFor="role-description">
          <Input
            id="role-description"
            value={form.description}
            disabled={readOnly}
            onChange={(event) => onFormChange({ ...form, description: event.target.value })}
            autoComplete="off"
          />
        </Form.Item>
        <Form.Item label="范围" htmlFor="role-scope">
          <Select<RoleItem['scope']>
            id="role-scope"
            aria-label="角色范围"
            value={form.scope}
            disabled={readOnly}
            onChange={(scope) => onFormChange({ ...form, scope })}
            options={[
              { value: 'user', label: '注册用户' },
              { value: 'manager', label: '管理端' },
              { value: 'both', label: '通用' },
            ]}
          />
        </Form.Item>
        <Form.Item label="权限" htmlFor="role-permissions">
          <RolePermissionPicker
            permissions={props.permissions}
            selected={form.permissionCodes}
            disabled={readOnly}
            onChange={(permissionCodes) => onFormChange({ ...form, permissionCodes })}
          />
        </Form.Item>
        {props.error !== null && (
          <Form.Item>
            <Alert type="error" showIcon title={props.error} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  )
}
