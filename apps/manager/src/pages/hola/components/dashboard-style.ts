/**
 * @name dashboard-style.ts
 * @description Hola 运营看板 Antd 语义插槽样式常量，统一主次卡片与数据面板的主题令牌。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { CSSProperties } from 'react'

/** 内联语义插槽，避免 antd CSS-in-JS 注入顺序导致 CSS Module 覆盖失效。 */
export const CARD_ROOT_STYLE: CSSProperties = {
  border: '1px solid var(--c-border)',
  background: 'var(--c-surface)',
}

/** 主指标卡以 2px 强调色左边框建立主次层级，不使用常驻阴影。 */
export const PRIMARY_CARD_ROOT_STYLE: CSSProperties = {
  ...CARD_ROOT_STYLE,
  borderLeft: '2px solid var(--c-accent)',
}

/** 指标卡内容统一内边距，去掉外层嵌套 Card 的双层留白。 */
export const CARD_BODY_STYLE: CSSProperties = {
  padding: 'var(--sp-5)',
}

/** 窄屏指标卡收紧内边距，为双列指标腾出数值空间。 */
export const COMPACT_CARD_BODY_STYLE: CSSProperties = {
  padding: 'var(--sp-4)',
}

/** 数据面板由分区标题与表格直接拼接，自身不留内层边距。 */
export const PANEL_BODY_STYLE: CSSProperties = {
  padding: 0,
}
