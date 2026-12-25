/**
 * @name login.tsx
 * @description 管理端登录页（Ant Design Form/Input/Button/Card）；管理端账号与 Hola 产品账号不互通。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { LoginOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Form, Input, Typography } from 'antd'
import type { ReactElement } from 'react'

import { apiBase } from '@common/config/api'
import { Brand } from '@widget/module/brand/brand'
import styles from '@pages/login/login.module.css'

/** 管理端登录页（Ant Design Form/Input/Button/Card）；管理端账号与 Hola 产品账号不互通。 */
export function Login(props: {
  busy: boolean
  error: string | null
  onSubmit: (email: string, password: string) => Promise<void>
}): ReactElement {
  return (
    <div className={styles.page}>
      <Card className={styles.card} styles={{ body: { padding: 'var(--sp-8)' } }}>
        <div className={styles.body}>
          <Brand />
          <div className={styles.intro}>
            <Typography.Title level={2} className={styles.title}>
              管理员登录
            </Typography.Title>
            <Typography.Text type="secondary" className={styles.subtitle}>
              使用管理端账号登录（与 Hola 产品账号不互通）。
            </Typography.Text>
          </div>

          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={(values: { email: string; password: string }) =>
              void props.onSubmit(values.email.trim(), values.password)
            }
          >
            <Form.Item
              label="邮箱"
              name="email"
              rules={[
                { required: true, message: '请输入邮箱' },
                { type: 'email', message: '请输入有效邮箱' },
              ]}
            >
              <Input
                id="manager-email"
                autoComplete="username"
                placeholder="admin@example.com"
                size="large"
              />
            </Form.Item>
            <Form.Item
              label="密码"
              name="password"
              rules={[
                { required: true, message: '请输入密码' },
                { min: 8, message: '密码至少 8 位' },
              ]}
            >
              <Input.Password
                id="manager-password"
                autoComplete="current-password"
                placeholder="至少 8 位"
                size="large"
              />
            </Form.Item>
            {props.error !== null && (
              <Form.Item>
                <Alert type="error" showIcon title={props.error} />
              </Form.Item>
            )}
            <Form.Item className={styles.submitItem}>
              <Button
                type="primary"
                icon={<LoginOutlined aria-hidden="true" />}
                htmlType="submit"
                block
                size="large"
                loading={props.busy}
              >
                {props.busy ? '请稍候…' : '登录'}
              </Button>
            </Form.Item>
          </Form>

          <Typography.Text type="secondary" className={styles.apiBase}>
            API：{apiBase}
          </Typography.Text>
        </div>
      </Card>
    </div>
  )
}
