/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { CheckOutlined, LogoutOutlined, UndoOutlined, UserOutlined } from '@ant-design/icons'
import { Avatar, Button, Drawer, Segmented, theme } from 'antd'
import './SettingsPanel.css'

import {
  DENSITY_LABELS,
  FONT_SIZE_LABELS,
  MODE_LABELS,
  PRESET_COLORS,
  type Density,
  type FontScale,
  type ThemeMode,
  type ThemeSettings,
} from '../../themes/config'

const FONT_PREVIEW_PX: Record<FontScale, number> = {
  small: 13,
  standard: 14,
  large: 16,
}

/**
 * 设置面板：主题相关的三项（外观 / 字号 / 布局）与账户操作集中在这里，
 * 左侧栏底部只保留一个用户入口，避免侧栏出现多套并列控件。
 */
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
}) {
  const { token } = theme.useToken()

  const update = (patch: Partial<ThemeSettings>): void => {
    props.onChange({ ...props.settings, ...patch })
  }

  return (
    <Drawer
      className="settings-drawer"
      title="设置"
      open={props.open}
      onClose={props.onClose}
      placement={props.mobile === true ? 'bottom' : 'right'}
      size={props.mobile === true ? '82%' : 380}
      styles={{
        body: props.mobile === true ? { padding: '8px 16px 24px' } : { padding: '8px 20px 24px' },
        section: props.mobile === true ? { borderRadius: '20px 20px 0 0' } : undefined,
      }}
    >
      <section className="settings-group">
        <h3 className="settings-group-title">主题</h3>

        <div className="settings-field">
          <span className="settings-label">外观</span>
          <Segmented<ThemeMode>
            block
            value={props.settings.mode}
            onChange={(mode) => update({ mode })}
            options={[
              { label: MODE_LABELS.light, value: 'light' },
              { label: MODE_LABELS.dark, value: 'dark' },
              { label: MODE_LABELS.system, value: 'system' },
            ]}
          />
        </div>

        <div className="settings-field">
          <span className="settings-label">字体大小</span>
          <Segmented<FontScale>
            block
            value={props.settings.fontScale}
            onChange={(fontScale) => update({ fontScale })}
            options={(['small', 'standard', 'large'] as const).map((value) => ({
              label: FONT_SIZE_LABELS[value],
              value,
            }))}
          />
          <p
            className="settings-preview"
            style={{ fontSize: FONT_PREVIEW_PX[props.settings.fontScale] }}
          >
            Aa 正文预览
          </p>
        </div>

        <div className="settings-field">
          <span className="settings-label">布局</span>
          <Segmented<Density>
            block
            value={props.settings.density}
            onChange={(density) => update({ density })}
            options={(['compact', 'standard', 'relaxed'] as const).map((value) => ({
              label: DENSITY_LABELS[value],
              value,
            }))}
          />
          <p className="settings-hint">紧凑适合数据密集，宽松适合演示与大屏。</p>
        </div>

        <div className="settings-field">
          <span className="settings-label">强调色</span>
          <div className="settings-swatches">
            {PRESET_COLORS.map((color) => {
              const selected = props.settings.primaryColor.toLowerCase() === color.toLowerCase()
              return (
                <button
                  key={color}
                  type="button"
                  className={selected ? 'settings-swatch is-selected' : 'settings-swatch'}
                  style={{
                    background: color,
                    // 用 token 生成选中环，避免写死深浅两套颜色。
                    boxShadow: selected
                      ? `0 0 0 2px ${token.colorBgElevated}, 0 0 0 4px ${color}`
                      : undefined,
                  }}
                  aria-label={`强调色 ${color}`}
                  aria-pressed={selected}
                  onClick={() => update({ primaryColor: color })}
                >
                  {selected && <CheckOutlined />}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">账户</h3>
        <div className="settings-account">
          <Avatar size={40} icon={<UserOutlined />} />
          <div className="settings-account-text">
            <span className="settings-account-name">{props.accountName}</span>
            <span className="settings-account-email">{props.accountEmail}</span>
          </div>
        </div>
        <Button
          block
          danger
          icon={<LogoutOutlined />}
          loading={props.busy}
          onClick={props.onSignOut}
        >
          退出登录
        </Button>
      </section>

      <div className="settings-foot">
        <span className="settings-endpoint">API {props.apiBase}</span>
        <Button type="link" size="small" icon={<UndoOutlined />} onClick={props.onReset}>
          恢复默认
        </Button>
      </div>
    </Drawer>
  )
}
