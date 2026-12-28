/**
 * @name pageFrame.tsx
 * @description 页面通用框架：统一操作栏、分区标题与内容面板的层次和间距。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Card, Typography } from 'antd'
import type { CSSProperties, ReactElement, ReactNode } from 'react'

import { CARD_ROOT_STYLE, PANEL_BODY_STYLE } from '@pages/hola/components/dashboard-style'
import { cx } from '@widget/lib/cx'
import styles from '@widget/module/page-frame/pageFrame.module.css'

const PANEL_BODY_FILL_STYLE: CSSProperties = {
  ...PANEL_BODY_STYLE,
  display: 'flex',
  minHeight: 0,
  flex: 1,
  flexDirection: 'column',
}

/**
 * 表格表头文本：强制单行，避免窄列把表头拆成两行打乱列高。
 *
 * @param title 表头文案
 * @returns 单行表头节点
 */
export function columnTitle(title: string): ReactElement {
  return <span className={styles.cellNowrap}>{title}</span>
}

/**
 * 页面操作栏：筛选条件居左，主次操作居右，避免按钮随窗口宽度乱序。
 *
 * @param props.filters 筛选控件
 * @param props.actions 操作按钮
 * @returns 操作栏
 */
export function PageToolbar(props: { filters?: ReactNode; actions?: ReactNode }): ReactElement {
  return (
    <div className={styles.toolbar}>
      <div className={styles.filters}>{props.filters}</div>
      <div className={styles.actions}>{props.actions}</div>
    </div>
  )
}

/**
 * 带图标与次级说明的分区面板，统一所有页面的标题与留白。
 *
 * @param props.icon 分区图标
 * @param props.title 分区标题
 * @param props.meta 次级说明（如记录数）
 * @param props.extra 标题右侧扩展
 * @param props.padded 内容区是否需要内边距（描述/表单类内容需要，表格不需要）
 * @param props.fill 是否占满剩余一屏高度并让内部表格正文滚动
 * @param props.children 面板内容
 * @returns 分区面板
 */
export function SectionCard(props: {
  icon?: ReactNode
  title: ReactNode
  meta?: ReactNode
  extra?: ReactNode
  padded?: boolean
  fill?: boolean
  children: ReactNode
}): ReactElement {
  return (
    <Card
      className={cx(styles.panel, props.fill === true && styles.panelFill)}
      styles={{
        root: CARD_ROOT_STYLE,
        body: props.fill === true ? PANEL_BODY_FILL_STYLE : PANEL_BODY_STYLE,
      }}
    >
      <div className={styles.panelHead}>
        <div className={styles.titleGroup}>
          {props.icon !== undefined && <span className={styles.icon}>{props.icon}</span>}
          <Typography.Title level={5} className={styles.sectionTitle}>
            {props.title}
          </Typography.Title>
          {props.meta !== undefined && (
            <Typography.Text type="secondary" className={styles.sectionMeta}>
              {props.meta}
            </Typography.Text>
          )}
        </div>
        {props.extra}
      </div>
      <div
        className={cx(
          styles.panelBody,
          props.fill === true && styles.panelBodyFill,
          props.padded === true && styles.panelBodyPadded,
        )}
      >
        {props.children}
      </div>
    </Card>
  )
}
