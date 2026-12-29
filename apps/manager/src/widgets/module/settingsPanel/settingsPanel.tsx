/**
 * @name settingsPanel.tsx
 * @description Ant Design 设置抽屉：主题选项与主题编辑器（Ant Design seed token）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  ArrowLeftOutlined,
  BgColorsOutlined,
  CheckOutlined,
  CopyOutlined,
  LogoutOutlined,
  RightOutlined,
  UndoOutlined,
  UserOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Avatar,
  Button,
  ColorPicker,
  Divider,
  Drawer,
  Flex,
  InputNumber,
  Popconfirm,
  Switch,
  Typography,
} from 'antd'
import { useState, type ReactElement } from 'react'

import { passesTextContrast } from '@common/config/color-contrast'
import type { ThemeSettings, ThemeTokens } from '@common/config/themes'
import styles from '@widget/module/settingsPanel/settingsPanel.module.css'

type View = 'menu' | 'theme'

/**
 * 设置抽屉：提供「主题」入口并进入 Ant Design 主题编辑器；账户区保留退出登录。
 *
 * @param props.open 是否打开
 * @param props.settings 当前主题配置
 * @param props.onChange 主题变更回调（实时生效）
 * @param props.onReset 恢复默认主题回调
 * @param props.onClose 关闭抽屉
 * @param props.onSignOut 退出登录
 * @returns 设置抽屉
 */
export function SettingsPanel(props: {
  open: boolean
  settings: ThemeSettings
  accountName: string
  accountEmail: string
  apiBase: string
  onClose: () => void
  onChange: (settings: ThemeSettings) => void
  onReset: () => void
  onSignOut: () => void
  busy?: boolean
  mobile?: boolean
}): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const [view, setView] = useState<View>('menu')
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const { token } = props.settings

  const update = (patch: Partial<ThemeTokens>): void => {
    props.onChange({ token: { ...token, ...patch } })
  }

  const close = (): void => {
    setView('menu')
    props.onClose()
  }

  const copyConfig = (): void => {
    void navigator.clipboard.writeText(JSON.stringify(props.settings, null, 2)).then(
      () => messageApi.success('主题配置已复制'),
      () => messageApi.error('复制失败'),
    )
  }

  const editor = (
    <div className={styles.page}>
      <Typography.Title level={3} className={styles.sectionTitle}>
        颜色
      </Typography.Title>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>品牌色</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            colorPrimary
          </Typography.Text>
        </div>
        <ColorPicker
          data-testid="theme-color-primary"
          value={token.colorPrimary}
          format="hex"
          showText
          onChangeComplete={(color) => update({ colorPrimary: color.toHexString() })}
        />
      </div>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>信息色</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            colorInfo
          </Typography.Text>
        </div>
        <ColorPicker
          data-testid="theme-color-info"
          value={token.colorInfo}
          format="hex"
          showText
          onChangeComplete={(color) => update({ colorInfo: color.toHexString() })}
        />
      </div>

      {(!passesTextContrast(token.colorPrimary) || !passesTextContrast(token.colorInfo)) && (
        <Alert
          data-testid="theme-contrast-warning"
          type="warning"
          showIcon
          title="当前强调色对浅色背景对比度不足 4.5:1，文字可读性可能受影响"
        />
      )}

      <div
        className={styles.preview}
        data-testid="theme-preview"
        data-wireframe={token.wireframe ? 'true' : 'false'}
        aria-label="主题实时预览"
        style={{ borderRadius: `${token.borderRadius}px` }}
      >
        <div className={styles.previewHead}>
          <span className={styles.previewTitle}>运营管理端</span>
          <span className={styles.previewTag}>示例标签</span>
        </div>
        <p className={styles.previewText}>字号、品牌色、圆角与线框风格实时生效。</p>
        <div className={styles.previewActions}>
          <span
            className={styles.previewPrimary}
            style={{ borderRadius: `${token.borderRadius}px` }}
          >
            主操作
          </span>
          <span
            className={styles.previewOutline}
            style={{ borderRadius: `${token.borderRadius}px` }}
          >
            次操作
          </span>
        </div>
      </div>

      <Divider className={styles.divider} />

      <Typography.Title level={3} className={styles.sectionTitle}>
        尺寸
      </Typography.Title>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>基础字号</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            fontSize
          </Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldHint}>
            同步缩放 Ant Design 组件与自定义界面字号
          </Typography.Text>
        </div>
        <InputNumber
          className={styles.numberInput}
          data-testid="theme-font-size"
          min={10}
          max={24}
          value={token.fontSize}
          onChange={(value) => update({ fontSize: value ?? 13 })}
        />
      </div>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>尺寸步长</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            sizeStep
          </Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldHint}>
            仅作用于 Ant Design 组件尺寸阶梯
          </Typography.Text>
        </div>
        <InputNumber
          className={styles.numberInput}
          data-testid="theme-size-step"
          min={0}
          max={8}
          value={token.sizeStep}
          onChange={(value) => update({ sizeStep: value ?? 4 })}
        />
      </div>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>尺寸变化单位</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            sizeUnit
          </Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldHint}>
            仅作用于 Ant Design 组件尺寸
          </Typography.Text>
        </div>
        <InputNumber
          className={styles.numberInput}
          data-testid="theme-size-unit"
          min={1}
          max={6}
          value={token.sizeUnit}
          onChange={(value) => update({ sizeUnit: value ?? 2 })}
        />
      </div>

      <Divider className={styles.divider} />

      <Typography.Title level={3} className={styles.sectionTitle}>
        风格
      </Typography.Title>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>圆角</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            borderRadius
          </Typography.Text>
        </div>
        <InputNumber
          className={styles.numberInput}
          data-testid="theme-border-radius"
          min={0}
          max={24}
          value={token.borderRadius}
          onChange={(value) => update({ borderRadius: value ?? 4 })}
        />
      </div>

      <div className={styles.fieldRow}>
        <div className={styles.fieldLabels}>
          <Typography.Text strong>线框化</Typography.Text>
          <Typography.Text type="secondary" className={styles.fieldKey}>
            wireframe
          </Typography.Text>
        </div>
        <Switch
          data-testid="theme-wireframe"
          aria-label="线框化"
          checked={token.wireframe}
          onChange={(checked) => update({ wireframe: checked })}
        />
      </div>

      <Divider className={styles.divider} />

      <Flex align="center" justify="space-between" gap={8}>
        <Typography.Text strong>主题配置</Typography.Text>
        <Button size="small" icon={<CopyOutlined aria-hidden="true" />} onClick={copyConfig}>
          复制
        </Button>
      </Flex>
      <pre className={styles.json} data-testid="theme-json">
        {JSON.stringify(props.settings, null, 2)}
      </pre>
    </div>
  )

  const menu = (
    <div className={styles.page}>
      <Button
        type="text"
        block
        className={styles.option}
        data-testid="settings-theme-option"
        icon={<BgColorsOutlined aria-hidden="true" />}
        onClick={() => {
          setDirection('forward')
          setView('theme')
        }}
      >
        <span className={styles.optionText}>
          <span className={styles.optionTitle}>主题</span>
          <span className={styles.optionSubtitle}>品牌色、字号、尺寸、圆角与线框风格</span>
        </span>
        <RightOutlined aria-hidden="true" className={styles.optionArrow} />
      </Button>

      <Divider />

      <div className={styles.accountRow}>
        <Avatar size={40} icon={<UserOutlined aria-hidden="true" />} />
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
        icon={<LogoutOutlined aria-hidden="true" />}
        disabled={props.busy}
        onClick={props.onSignOut}
      >
        退出登录
      </Button>
    </div>
  )

  return (
    <Drawer
      open={props.open}
      onClose={close}
      title={view === 'theme' ? '主题设置' : '设置'}
      placement={props.mobile === true ? 'bottom' : 'right'}
      size={props.mobile === true ? (view === 'theme' ? '85dvh' : 'auto') : 380}
      extra={
        view === 'theme' ? (
          <Button
            type="text"
            icon={<ArrowLeftOutlined aria-hidden="true" />}
            aria-label="返回设置"
            data-testid="theme-back"
            onClick={() => {
              setDirection('back')
              setView('menu')
            }}
          />
        ) : undefined
      }
      footer={
        <div className={styles.footer}>
          <Typography.Text type="secondary" className={styles.apiBase}>
            API {props.apiBase}
          </Typography.Text>
          {view === 'theme' ? (
            <Flex gap={8}>
              <Popconfirm
                title="恢复默认主题配置？"
                description="当前自定义的颜色、字号与圆角将被重置。"
                okText="恢复"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={props.onReset}
              >
                <Button icon={<UndoOutlined aria-hidden="true" />} data-testid="theme-reset">
                  恢复默认
                </Button>
              </Popconfirm>
              <Button type="primary" icon={<CheckOutlined aria-hidden="true" />} onClick={close}>
                完成
              </Button>
            </Flex>
          ) : undefined}
        </div>
      }
    >
      <div
        key={view}
        className={styles.view}
        data-direction={direction}
        data-testid="settings-view"
      >
        {view === 'theme' ? editor : menu}
      </div>
    </Drawer>
  )
}
