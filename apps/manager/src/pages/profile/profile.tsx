/**
 * @name profile.tsx
 * @description 个人中心（Ant Design Card/Descriptions/Tag）：账号信息、角色与权限。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  CopyOutlined,
  IdcardOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { App as AntdApp, Avatar, Button, Descriptions, Skeleton, Tag, Typography } from 'antd'
import type { ReactElement } from 'react'

import type { MeResponse } from '@widget/api/interface/auth'
import { formatDate } from '@widget/lib/format-date'
import { useMediaQuery } from '@widget/lib/use-media-query'
import { SectionCard } from '@widget/module/page-frame/pageFrame'
import styles from '@pages/profile/profile.module.css'

/** 个人中心（Ant Design Card/Descriptions/Tag）：账号信息、角色与权限。 */
export function Profile(props: { me: MeResponse | null; loading: boolean }): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const wide = useMediaQuery('(min-width: 1024px)')

  if (props.me === null) {
    return (
      <div className={styles.page} data-profile-page>
        <SectionCard icon={<IdcardOutlined aria-hidden="true" />} title="账号信息" padded>
          {props.loading ? (
            <Skeleton active title={false} paragraph={{ rows: 4 }} />
          ) : (
            <Typography.Text type="secondary">暂无数据</Typography.Text>
          )}
        </SectionCard>
      </div>
    )
  }

  const { manager, roles, permissions } = props.me

  return (
    <div className={styles.page} data-profile-page>
      <SectionCard icon={<IdcardOutlined aria-hidden="true" />} title="账号信息" padded>
        <div className={styles.identity}>
          <Avatar size={44} icon={<UserOutlined aria-hidden="true" />} className={styles.avatar} />
          <div className={styles.identityText}>
            <div className={styles.nameRow}>
              <span className={styles.displayName}>{manager.displayName}</span>
              <Tag color={manager.status === 'active' ? 'success' : 'error'}>
                {manager.status === 'active' ? '启用' : '禁用'}
              </Tag>
            </div>
            <span className={styles.email}>{manager.email}</span>
          </div>
        </div>
        <Descriptions
          className={styles.meta}
          size="medium"
          column={wide ? 2 : 1}
          items={[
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
            {
              key: 'created',
              label: '创建时间',
              children: <span className={styles.time}>{formatDate(manager.createdAt)}</span>,
            },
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
