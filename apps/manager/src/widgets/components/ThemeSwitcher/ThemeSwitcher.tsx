import { App as AntdApp, Button, ColorPicker, Popover, Select, Slider, Space } from 'antd'
import { BgColorsOutlined } from '@ant-design/icons'
import './ThemeSwitcher.css'

import {
  DEFAULT_THEME,
  PRESET_COLORS,
  PRESET_LABELS,
  type ThemePreset,
  type ThemeSettings,
} from '../../themes/config'

export function ThemeSwitcher(props: {
  settings: ThemeSettings
  onChange: (settings: ThemeSettings) => void
}) {
  const { message } = AntdApp.useApp()

  const content = (
    <Space orientation="vertical" style={{ width: 250 }} size={14}>
      <div>
        <div className="theme-label">主题模式</div>
        <Select<ThemePreset>
          value={props.settings.preset}
          style={{ width: '100%' }}
          onChange={(preset) => {
            props.onChange({ ...props.settings, preset })
            message.success(`已切换为${PRESET_LABELS[preset]}`)
          }}
          options={(Object.keys(PRESET_LABELS) as ThemePreset[]).map((key) => ({
            value: key,
            label: PRESET_LABELS[key],
          }))}
        />
      </div>
      <div>
        <div className="theme-label">品牌主色</div>
        <Space size={8} wrap>
          {PRESET_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`主色 ${color}`}
              className={
                props.settings.primaryColor.toLowerCase() === color.toLowerCase()
                  ? 'color-swatch selected'
                  : 'color-swatch'
              }
              style={{ background: color }}
              onClick={() => props.onChange({ ...props.settings, primaryColor: color })}
            />
          ))}
          <ColorPicker
            size="small"
            value={props.settings.primaryColor}
            onChangeComplete={(color) =>
              props.onChange({ ...props.settings, primaryColor: color.toHexString() })
            }
          />
        </Space>
      </div>
      <div>
        <div className="theme-label">圆角 · {props.settings.borderRadius}px</div>
        <Slider
          min={0}
          max={16}
          value={props.settings.borderRadius}
          onChange={(value) => props.onChange({ ...props.settings, borderRadius: value })}
        />
      </div>
      <Button
        size="small"
        block
        onClick={() => {
          props.onChange(DEFAULT_THEME)
          message.success('已恢复默认主题')
        }}
      >
        恢复默认
      </Button>
    </Space>
  )

  return (
    <Popover content={content} title="主题设置" trigger="click" placement="rightBottom">
      <Button type="text" icon={<BgColorsOutlined />} aria-label="主题设置">
        主题
      </Button>
    </Popover>
  )
}
