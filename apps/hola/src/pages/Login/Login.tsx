/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Form, Input, Segmented, Typography, theme } from 'antd'
import { useState, type ReactElement } from 'react'

import { Brand } from '../../widgets/components/Brand/Brand'
import styles from './Login.module.css'

export type AuthMode = 'login' | 'register'

export interface LoginValues {
  email: string
  password: string
  displayName?: string
}

export function Login(props: {
  busy: boolean
  error: string | null
  onSubmit: (mode: AuthMode, values: LoginValues) => void
}): ReactElement {
  const { token } = theme.useToken()
  const [mode, setMode] = useState<AuthMode>('login')
  const [form] = Form.useForm<LoginValues>()

  return (
    <div className={styles.wrap}>
      <Card className={styles.card} styles={{ body: { padding: 32 } }}>
        <Brand color={token.colorPrimary} />
        <Typography.Title level={3} style={{ marginBottom: 4 }}>
          {mode === 'login' ? '登录 Hola' : '注册 Hola 账号'}
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          {mode === 'login' ? '使用邮箱与密码继续。' : '创建一个新账号开始使用产品端。'}
        </Typography.Paragraph>

        <Segmented<AuthMode>
          block
          value={mode}
          onChange={(next) => {
            setMode(next)
            form.resetFields()
          }}
          options={[
            { label: '登录', value: 'login' },
            { label: '注册', value: 'register' },
          ]}
          style={{ marginBottom: 20 }}
        />

        <Form<LoginValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => void props.onSubmit(mode, values)}
        >
          {mode === 'register' && (
            <Form.Item label="显示名称" name="displayName">
              <Input autoComplete="nickname" prefix={<UserOutlined />} placeholder="可选" />
            </Form.Item>
          )}
          <Form.Item
            label="邮箱"
            name="email"
            rules={[{ required: true, type: 'email', message: '请输入有效邮箱' }]}
          >
            <Input
              autoComplete="username"
              prefix={<MailOutlined />}
              placeholder="you@example.com"
            />
          </Form.Item>
          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, min: 8, message: '密码至少 8 位' }]}
          >
            <Input.Password
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              prefix={<LockOutlined />}
              placeholder="至少 8 位"
            />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" block loading={props.busy}>
              {mode === 'login' ? '登录' : '注册并登录'}
            </Button>
          </Form.Item>
        </Form>

        {props.error !== null && (
          <Alert type="error" showIcon message={props.error} style={{ marginTop: 16 }} />
        )}
      </Card>
    </div>
  )
}
