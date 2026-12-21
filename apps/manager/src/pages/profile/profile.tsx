/**
 * @name profile.tsx
 * @description 个人中心：账号信息、角色与权限。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Copy } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/widgets/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/widgets/ui/card'
import type { MeResponse } from '../../widgets/api/interface/auth'
import { formatDate } from '../../widgets/lib/format-date'
import styles from './profile.module.css'

/** 个人中心：账号信息、角色与权限。 */
export function Profile(props: { me: MeResponse | null; loading: boolean }) {
  if (props.me === null) {
    return (
      <Card>
        <CardContent className={styles.emptyText}>
          {props.loading ? '加载中…' : '暂无数据'}
        </CardContent>
      </Card>
    )
  }

  const { manager, roles, permissions } = props.me

  return (
    <div className={styles.page}>
      <Card>
        <CardHeader className={styles.cardHead}>
          <CardTitle className={styles.cardTitle}>账号信息</CardTitle>
        </CardHeader>
        <CardContent className={styles.grid}>
          <Info label="显示名称" value={manager.displayName} />
          <Info label="邮箱" value={manager.email} />
          <div className={styles.field}>
            <div className={styles.label}>状态</div>
            <div>
              <Badge variant={manager.status === 'active' ? 'success' : 'destructive'}>
                {manager.status === 'active' ? '启用' : '禁用'}
              </Badge>
            </div>
          </div>
          <div className={styles.field}>
            <div className={styles.label}>账号 ID</div>
            <button
              type="button"
              className={styles.idButton}
              onClick={() => {
                void navigator.clipboard.writeText(manager.id).then(
                  () => toast.success('账号 ID 已复制'),
                  () => toast.error('复制失败'),
                )
              }}
            >
              <span className={styles.value}>{manager.id}</span>
              <Copy />
            </button>
          </div>
          <Info label="创建时间" value={formatDate(manager.createdAt)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className={styles.cardHead}>
          <CardTitle className={styles.cardTitle}>角色与权限</CardTitle>
        </CardHeader>
        <CardContent className={styles.section}>
          <div className={styles.group}>
            <div className={styles.label}>角色</div>
            <div className={styles.badges}>
              {roles.length === 0 ? (
                <span className={styles.muted}>无</span>
              ) : (
                roles.map((role) => <Badge key={role}>{role}</Badge>)
              )}
            </div>
          </div>
          <div className={styles.group}>
            <div className={styles.label}>权限</div>
            <div className={styles.badges}>
              {permissions.length === 0 ? (
                <span className={styles.muted}>无</span>
              ) : (
                permissions.map((permission) => (
                  <Badge key={permission} variant="secondary">
                    {permission}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Info(props: { label: string; value: string }): ReactElement {
  return (
    <div className={styles.field}>
      <div className={styles.label}>{props.label}</div>
      <div className={styles.value} title={props.value}>
        {props.value}
      </div>
    </div>
  )
}
