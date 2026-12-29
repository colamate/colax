/**
 * @name ManagerCreateDialog.tsx
 * @description 新建管理员弹窗（Ant Design Modal + Form）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined, PlusOutlined } from '@ant-design/icons'
import { Alert, Button, Flex, Form, Input, Modal } from 'antd'
import type { ReactElement } from 'react'

import type { RoleItem } from '@widget/api/interface/roles'
import type { ManagerFormValues } from '@pages/permissions/interface/types'
import { RoleChecklist } from '@pages/permissions/components/RoleChecklist'

/**
 * 新建管理员弹窗。
 *
 * @param props.open 是否显示
 * @param props.form 受控表单值
 * @param props.roles 可分配角色
 * @param props.busy 提交中
 * @param props.error 当前错误文案
 * @param props.onFormChange 表单变化回调
 * @param props.onSubmit 表单提交回调
 * @param props.onClose 关闭回调
 * @returns 新建管理员弹窗
 */
export function ManagerCreateDialog(props: {
  open: boolean
  form: ManagerFormValues
  roles: RoleItem[]
  busy: boolean
  error: string | null
  onFormChange: (next: ManagerFormValues) => void
  onSubmit: () => void
  onClose: () => void
}): ReactElement {
  const { form, onFormChange } = props
  const [formInstance] = Form.useForm()

  return (
    <Modal
      open={props.open}
      title="新建管理员"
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
            icon={<PlusOutlined aria-hidden="true" />}
            loading={props.busy}
            onClick={() => formInstance.submit()}
          >
            创建
          </Button>
        </Flex>
      }
    >
      <Form form={formInstance} layout="vertical" onFinish={props.onSubmit}>
        <Form.Item label="邮箱" htmlFor="manager-new-email">
          <Input
            id="manager-new-email"
            value={form.email}
            onChange={(event) => onFormChange({ ...form, email: event.target.value })}
            autoComplete="off"
          />
        </Form.Item>
        <Form.Item label="名称" htmlFor="manager-new-name">
          <Input
            id="manager-new-name"
            value={form.displayName}
            onChange={(event) => onFormChange({ ...form, displayName: event.target.value })}
            autoComplete="off"
          />
        </Form.Item>
        <Form.Item label="初始密码（至少 8 位）" htmlFor="manager-new-password">
          <Input.Password
            id="manager-new-password"
            value={form.password}
            onChange={(event) => onFormChange({ ...form, password: event.target.value })}
            autoComplete="new-password"
          />
        </Form.Item>
        <Form.Item label="角色">
          <RoleChecklist
            roles={props.roles}
            selected={form.roleCodes}
            onChange={(roleCodes) => onFormChange({ ...form, roleCodes })}
            showPermissionCount={true}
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
