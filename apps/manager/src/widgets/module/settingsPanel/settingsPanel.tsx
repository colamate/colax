/**
 * @name settingsPanel.tsx
 * @description Ant Design Drawer 设置面板：主题、字号、密度、强调色与账户操作。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { LogoutOutlined, ReloadOutlined, UserOutlined } from '@ant-design/icons'
import { Avatar, Button, Divider, Drawer, Segmented, Space, Typography } from 'antd'
import type { ReactElement } from 'react'

import {
  DENSITY_LABELS,
  FONT_SIZE_LABELS,
  MODE_LABELS,
  PRESET_COLORS,
  type Density,
  type FontScale,
  type ThemeMode,
  type ThemeSettings,
} from '@common/config/themes'
import styles from '@widget/module/settingsPanel/settingsPanel.module.css'

/** Ant Design Drawer 设置面板：主题、字号、密度、强调色与账户操作。 */
export function SettingsPanel(props: {
  open: boolean
  settings: ThemeSettings
  accountName: string
  accountEmail: string
  apiBase: string
  busy?: boolean
  mobile?: boolean
  onClose: () => void
  onChange: (settings: ThemeSettings) => void
  onReset: () => void
  onSignOut: () => void
}): ReactElement {
  const update = (patch: Partial<ThemeSettings>): void => {
    props.onChange({ ...props.settings, ...patch })
  }

  return (
    <Drawer
      open={props.open}
      onClose={props.onClose}
      title="设置"
      placement={props.mobile === true ? 'bottom' : 'right'}
      size={props.mobile === true ? '60%' : 380}
      footer={
        <div className={styles.footer}>
          <Typography.Text type="secondary" className={styles.apiBase}>
            API {props.apiBase}
          </Typography.Text>
          <Button icon={<ReloadOutlined />} onClick={props.onReset}>
            恢复默认
          </Button>
        </div>
      }
    >
      <div className={styles.page}>
        <section className={styles.section}>
          <Typography.Title level={5} className={styles.sectionTitle}>
            主题
          </Typography.Title>

          <div className={styles.group}>
            <Typography.Text type="secondary">外观</Typography.Text>
            <Segmented<ThemeMode>
              value={props.settings.mode}
              onChange={(mode) => update({ mode })}
              options={(['light', 'dark', 'system'] as const).map((value) => ({
                value,
                label: MODE_LABELS[value],
              }))}
            />
          </div>

          <div className={styles.group}>
            <Typography.Text type="secondary">字体大小</Typography.Text>
            <Segmented<FontScale>
              value={props.settings.fontScale}
              onChange={(fontScale) => update({ fontScale })}
              options={(['small', 'standard', 'large'] as const).map((value) => ({
                value,
                label: FONT_SIZE_LABELS[value],
              }))}
            />
          </div>

          <div className={styles.group}>
            <Typography.Text type="secondary">布局</Typography.Text>
            <Segmented<Density>
              value={props.settings.density}
              onChange={(density) => update({ density })}
              options={(['compact', 'standard', 'relaxed'] as const).map((value) => ({
                value,
                label: DENSITY_LABELS[value],
              }))}
            />
            <Typography.Text type="secondary" className={styles.hint}>
              紧凑适合数据密集，宽松适合演示与大屏。
            </Typography.Text>
          </div>

          <div className={styles.group}>
            <Typography.Text type="secondary">强调色</Typography.Text>
            <Space wrap size={8}>
              {PRESET_COLORS.map((color) => {
                const selected = props.settings.primaryColor.toLowerCase() === color.toLowerCase()
                return (
                  <Button
                    key={color}
                    shape="circle"
                    size="small"
                    aria-label={`强调色 ${color}`}
                    aria-pressed={selected}
                    style={{
                      width: 28,
                      height: 28,
                      background: color,
                      borderColor: selected ? 'var(--c-fg)' : color,
                      boxShadow: selected
                        ? `0 0 0 2px var(--c-surface), 0 0 0 4px ${color}`
                        : undefined,
                    }}
                    onClick={() => update({ primaryColor: color })}
                  />
                )
              })}
            </Space>
          </div>
        </section>

        <Divider />

        <section className={styles.section}>
          <Typography.Title level={5} className={styles.sectionTitle}>
            账户
          </Typography.Title>
          <div className={styles.accountRow}>
            <Avatar size={40} icon={<UserOutlined />} />
            <div className={styles.accountText}>
              <Typography.Text strong>{props.accountName}</Typography.Text>
              <Typography.Text type="secondary" className={styles.accountEmail}>
                {props.accountEmail}
              </Typography.Text>
            </div>
          </div>
          <Button
            danger
            block
            icon={<LogoutOutlined />}
            disabled={props.busy}
            onClick={props.onSignOut}
          >
            退出登录
          </Button>
        </section>
      </div>
    </Drawer>
  )
}
