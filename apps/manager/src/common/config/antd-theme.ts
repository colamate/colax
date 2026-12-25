/**
 * @name antd-theme.ts
 * @description 将主题编辑器配置映射为 Ant Design ConfigProvider 主题令牌。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ThemeConfig } from 'antd'

import type { ThemeSettings } from '@common/config/themes'

/**
 * 生成 Ant Design 主题配置：只透传主题编辑器管理的 seed token，其余组件使用 Antd 默认样式。
 *
 * @param settings 主题编辑器配置
 * @returns ConfigProvider theme 配置
 */
export function buildAntdTheme(settings: ThemeSettings): ThemeConfig {
  return {
    token: {
      colorPrimary: settings.token.colorPrimary,
      colorInfo: settings.token.colorInfo,
      fontSize: settings.token.fontSize,
      sizeStep: settings.token.sizeStep,
      sizeUnit: settings.token.sizeUnit,
      borderRadius: settings.token.borderRadius,
      wireframe: settings.token.wireframe,
    },
    components: {
      // 按钮图标 2px、导航图标 4px；表格保留舒适内边距，避免主题 sizeUnit=2 时内容贴边。
      Button: {
        iconGap: 2,
      },
      Menu: {
        horizontalLineHeight: 'var(--topbar-h)',
        iconMarginInlineEnd: 4,
      },
      Table: {
        cellPaddingInline: 12,
        cellPaddingBlock: 12,
        cellPaddingInlineMD: 12,
        cellPaddingBlockMD: 12,
      },
    },
  }
}
