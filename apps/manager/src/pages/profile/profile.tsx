/**
 * @name profile.tsx
 * @description 个人中心（Ant Design Card/Descriptions/Tag）：账号信息、角色与权限。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CopyOutlined, IdcardOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Card, Descriptions, Skeleton, Tag, Typography } from 'antd'
import type { ReactElement } from 'react'

import type { MeResponse } from '@widget/api/interface/auth'
import { formatDate } from '@widget/lib/format-date'
import { SectionCard } from '@widget/module/page-frame/pageFrame'
import styles from '@pages/profile/profile.module.css'

/** 个人中心（Ant Design Card/Descriptions/Tag）：账号信息、角色与权限。 */
export function Profile(props: { me: MeResponse | null; loading: boolean }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()

  if (props.me === null) {
    return (
      <div className={styles.page} data-profile-page>
        <Card>
          {props.loading ? (
            <Skeleton active title={false} paragraph={{ rows: 4 }} />
          ) : (
            <Typography.Text type="secondary">暂无数据</Typography.Text>
          )}
        </Card>
      </div>
    )
  }

  const { manager, roles, permissions } = props.me

  return (
    <div className={styles.page} data-profile-page>
      <SectionCard icon={<IdcardOutlined aria-hidden="true" />} title="账号信息" padded>
        <Descriptions
          size="medium"
          column={{ xs: 1, sm: 2, lg: 3 }}
          items={[
            { key: 'name', label: '显示名称', children: manager.displayName },
            { key: 'email', label: '邮箱', children: manager.email },
            {
              key: 'status',
              label: '状态',
              children: (
                <Tag color={manager.status === 'active' ? 'success' : 'error'}>
                  {manager.status === 'active' ? '启用' : '禁用'}
                </Tag>
              ),
            },
            {
              key: 'id',
              label: '账号 ID',
              children: (
                <Button
                  type="link"
                  size="small"
                  icon={<CopyOutlined aria-hidden="true" />}
                  className={styles.idButton}
                  title={manager.id}
                  onClick={() => {
                    void navigator.clipboard.writeText(manager.id).then(
                      () => messageApi.success('账号 ID 已复制'),
                      () => messageApi.error('复制失败'),
                    )
                  }}
                >
                  {manager.id}
                </Button>
              ),
            },
            { key: 'created', label: '创建时间', children: formatDate(manager.createdAt) },
          ]}
        />
      </SectionCard>

      <SectionCard
        icon={<SafetyCertificateOutlined aria-hidden="true" />}
        title="角色与权限"
        padded
      >
        <div className={styles.section}>
          <div className={styles.group}>
            <div className={styles.groupLabel}>
              角色
              <span className={styles.groupMeta}>共 {roles.length} 个</span>
            </div>
            <div className={styles.tags}>
              {roles.length === 0 ? (
                <Typography.Text type="secondary">未分配角色</Typography.Text>
              ) : (
                roles.map((role) => (
                  <Tag key={role} color="blue">
                    {role}
                  </Tag>
                ))
              )}
            </div>
          </div>
          <div className={styles.group}>
            <div className={styles.groupLabel}>
              权限
              <span className={styles.groupMeta}>共 {permissions.length} 项</span>
            </div>
            <div className={styles.tags}>
              {permissions.length === 0 ? (
                <Typography.Text type="secondary">未授予权限</Typography.Text>
              ) : (
                permissions.map((permission) => <Tag key={permission}>{permission}</Tag>)
              )}
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}
