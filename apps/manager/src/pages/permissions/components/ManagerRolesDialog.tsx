/**
 * @name ManagerRolesDialog.tsx
 * @description 设置管理员角色弹窗（Ant Design Modal）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined, SaveOutlined } from '@ant-design/icons'
import { Button, Flex, Modal } from 'antd'
import type { ReactElement } from 'react'

import type { ManagerItem } from '@widget/api/interface/managers'
import type { RoleItem } from '@widget/api/interface/roles'
import { RoleChecklist } from '@pages/permissions/components/RoleChecklist'

/**
 * 设置管理员角色弹窗。
 *
 * @param props.manager 目标管理员；null 表示关闭
 * @param props.roles 可分配角色
 * @param props.selected 已选角色码
 * @param props.busy 提交中
 * @param props.onChange 勾选变化回调
 * @param props.onSave 保存回调
 * @param props.onClose 关闭回调
 * @returns 设置角色弹窗
 */
export function ManagerRolesDialog(props: {
  manager: ManagerItem | null
  roles: RoleItem[]
  selected: string[]
  busy: boolean
  onChange: (next: string[]) => void
  onSave: () => void
  onClose: () => void
}): ReactElement {
  return (
    <Modal
      open={props.manager !== null}
      title={props.manager === null ? '设置角色' : `设置角色 · ${props.manager.displayName}`}
      onCancel={props.onClose}
      destroyOnHidden
      cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
      footer={
        <Flex justify="flex-end" gap={8}>
          <Button icon={<CloseOutlined aria-hidden="true" />} onClick={props.onClose}>
            取消
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined aria-hidden="true" />}
            loading={props.busy}
            onClick={props.onSave}
          >
            保存
          </Button>
        </Flex>
      }
    >
      <RoleChecklist
        roles={props.roles}
        selected={props.selected}
        onChange={props.onChange}
        showPermissionCount={true}
      />
    </Modal>
  )
}
