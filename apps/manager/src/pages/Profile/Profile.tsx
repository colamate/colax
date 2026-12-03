/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Descriptions, Space, Tag, Typography } from 'antd'
import './Profile.css'

import type { MeResponse } from '../../widgets/apis/client'
import { formatDate } from '../../widgets/libs/format-date'

export function Profile(props: { me: MeResponse | null; loading: boolean }) {
  if (props.me === null) {
    return (
      <div className="panel-card">
        <Typography.Paragraph type="secondary">
          {props.loading ? '加载中…' : '暂无数据'}
        </Typography.Paragraph>
      </div>
    )
  }

  const { manager, roles, permissions } = props.me

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div className="panel-card">
        <Typography.Title level={5}>账号信息</Typography.Title>
        <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="middle">
          <Descriptions.Item label="显示名称">{manager.displayName}</Descriptions.Item>
          <Descriptions.Item label="邮箱">{manager.email}</Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={manager.status === 'active' ? 'success' : 'error'}>
              {manager.status === 'active' ? '启用' : '禁用'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="账号 ID">
            <Typography.Text code copyable>
              {manager.id}
            </Typography.Text>
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">{formatDate(manager.createdAt)}</Descriptions.Item>
        </Descriptions>
      </div>

      <div className="panel-card">
        <Typography.Title level={5}>角色与权限</Typography.Title>
        <Space orientation="vertical" style={{ width: '100%' }}>
          <div>
            <Typography.Text type="secondary">角色</Typography.Text>
            <div className="tag-row">
              {roles.length === 0 ? (
                <Typography.Text type="secondary">无</Typography.Text>
              ) : (
                roles.map((role) => (
                  <Tag key={role} color="blue">
                    {role}
                  </Tag>
                ))
              )}
            </div>
          </div>
          <div>
            <Typography.Text type="secondary">权限</Typography.Text>
            <div className="tag-row">
              {permissions.length === 0 ? (
                <Typography.Text type="secondary">无</Typography.Text>
              ) : (
                permissions.map((permission) => (
                  <Tag key={permission} variant="filled">
                    {permission}
                  </Tag>
                ))
              )}
            </div>
          </div>
        </Space>
      </div>
    </Space>
  )
}
