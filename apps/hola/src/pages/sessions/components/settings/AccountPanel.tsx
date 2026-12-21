/**
 * @name AccountPanel.tsx
 * @description 用户中心：身份、账号元信息与退出登录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { LogOut, UserRound } from 'lucide-react'
import type { ReactElement } from 'react'

import { Avatar, AvatarFallback } from '@widget/ui/avatar'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { cx } from '@widget/lib/cx'
import type { Account } from '@widget/api/interface/auth'
import styles from '@pages/sessions/components/settings/AccountPanel.module.css'

/** 用户中心：身份、账号元信息与退出登录。 */
export function AccountPanel(props: {
  account: Account | null
  email: string
  onSignOut(): void
}): ReactElement {
  return (
    <div className={`wgt-AccountPanel ${styles.panel}`}>
      <div className={styles.profile}>
        <Avatar className={styles.avatar}>
          <AvatarFallback>
            <UserRound />
          </AvatarFallback>
        </Avatar>
        <div className={styles.identity}>
          <div className={styles.name}>{props.account?.displayName ?? 'Hola 用户'}</div>
          <div className={styles.email}>{props.email}</div>
        </div>
      </div>

      <Card className={styles.metaCard}>
        <CardContent className={styles.metaBody}>
          <MetaRow label="用户 ID" value={props.account?.id ?? '—'} mono />
          <MetaRow
            label="账号状态"
            value={props.account?.status === 'active' ? '正常' : '已停用'}
          />
          <MetaRow
            label="注册时间"
            value={
              props.account === null
                ? '—'
                : new Date(props.account.createdAt).toLocaleString('zh-CN')
            }
          />
        </CardContent>
      </Card>

      <Button variant="outline" className={styles.signOut} onClick={props.onSignOut}>
        <LogOut />
        退出登录
      </Button>
    </div>
  )
}

function MetaRow(props: { label: string; value: string; mono?: boolean }): ReactElement {
  return (
    <div className={styles.metaRow}>
      <span className={styles.metaLabel}>{props.label}</span>
      <span
        className={cx(styles.metaValue, props.mono === true && styles.mono)}
        title={props.value}
      >
        {props.value}
      </span>
    </div>
  )
}
