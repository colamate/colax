import { Alert, Button, Form, Input, Typography, theme } from 'antd'
import { LockOutlined, UserOutlined } from '@ant-design/icons'
import './Login.css'

import { apiBase } from '../../widgets/apis/client'
import { Brand } from '../../widgets/components/Brand/Brand'

export function Login(props: {
  busy: boolean
  error: string | null
  onSubmit: (email: string, password: string) => Promise<void>
}) {
  const { token } = theme.useToken()

  return (
    <div
      className="login-wrap"
      style={{
        background: `radial-gradient(circle at 20% 10%, ${token.colorPrimaryBg}, transparent 45%), ${token.colorBgLayout}`,
      }}
    >
      <div className="login-card" style={{ border: `1px solid ${token.colorBorderSecondary}` }}>
        <Brand className="login-brand" color={token.colorPrimary} />
        <Typography.Title level={3}>管理员登录</Typography.Title>
        <Typography.Paragraph type="secondary">
          使用管理端账号登录（与 Hola 产品账号不互通）。
        </Typography.Paragraph>

        <Form<{ email: string; password: string }>
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => void props.onSubmit(values.email, values.password)}
        >
          <Form.Item
            label="邮箱"
            name="email"
            rules={[{ required: true, type: 'email', message: '请输入有效邮箱' }]}
          >
            <Input
              autoComplete="username"
              prefix={<UserOutlined />}
              placeholder="admin@example.com"
            />
          </Form.Item>
          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, min: 8, message: '密码至少 8 位' }]}
          >
            <Input.Password
              autoComplete="current-password"
              prefix={<LockOutlined />}
              placeholder="至少 8 位"
            />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block loading={props.busy}>
              登录
            </Button>
          </Form.Item>
        </Form>

        {props.error !== null && (
          <Alert type="error" showIcon message={props.error} style={{ marginTop: 16 }} />
        )}
        <Typography.Paragraph type="secondary" className="login-api">
          API：{apiBase}
        </Typography.Paragraph>
      </div>
    </div>
  )
}
