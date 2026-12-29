/**
 * @name pageFrame.tsx
 * @description 页面通用框架：统一操作栏、分区标题与内容面板的层次和间距。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { FilterOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Typography } from 'antd'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { useState } from 'react'

import { CARD_ROOT_STYLE, PANEL_BODY_STYLE } from '@pages/hola/components/dashboard-style'
import { cx } from '@widget/lib/cx'
import { useIsMobile } from '@widget/lib/use-media-query'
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
 * 移动端当 `collapsible` 为 true 时，筛选器默认收起为「筛选（N）」按钮，释放表格结果区。
 *
 * @param props.filters 筛选控件
 * @param props.actions 操作按钮
 * @param props.collapsible 移动端是否折叠筛选区（列表页开启）
 * @param props.activeFilterCount 当前已启用的筛选数量
 * @returns 操作栏
 */
export function PageToolbar(props: {
  filters?: ReactNode
  actions?: ReactNode
  collapsible?: boolean
  activeFilterCount?: number
}): ReactElement {
  const mobile = useIsMobile()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const showToggle = props.collapsible === true && mobile
  const filtersVisible = !showToggle || filtersOpen
  const filterCount = props.activeFilterCount ?? 0
  return (
    <div className={cx(styles.toolbar, showToggle && styles.toolbarCollapsible)}>
      {showToggle && (
        <Button
          className={styles.filterToggle}
          icon={<FilterOutlined aria-hidden="true" />}
          aria-expanded={filtersOpen}
          aria-controls="manager-toolbar-filters"
          data-testid="toolbar-filter-toggle"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          筛选{filterCount > 0 ? `（${filterCount}）` : ''}
        </Button>
      )}
      {filtersVisible && (
        <div id="manager-toolbar-filters" className={styles.filters}>
          {props.filters}
        </div>
      )}
      <div className={styles.actions}>{props.actions}</div>
    </div>
  )
}

/**
 * 表格空态：在提示文案之外提供下一步操作入口（清空筛选、新建或刷新）。
 *
 * @param props.title 空态主文案
 * @param props.hint 补充说明
 * @param props.action 操作按钮
 * @returns 空态节点
 */
export function TableEmpty(props: {
  title: string
  hint?: string
  action?: ReactNode
}): ReactElement {
  return (
    <div className={styles.empty} data-testid="table-empty">
      <span className={styles.emptyTitle}>{props.title}</span>
      {props.hint !== undefined && <span className={styles.emptyHint}>{props.hint}</span>}
      {props.action !== undefined && <div className={styles.emptyAction}>{props.action}</div>}
    </div>
  )
}

/**
 * 列表错误提示：保留关闭能力，并提供一键重试入口。
 *
 * @param props.message 错误文案
 * @param props.onRetry 重试回调
 * @param props.onClose 关闭回调
 * @returns Alert 节点
 */
export function RetryAlert(props: {
  message: string
  onRetry: () => void
  onClose: () => void
}): ReactElement {
  return (
    <Alert
      type="error"
      showIcon
      title={props.message}
      closable={{ onClose: props.onClose }}
      action={
        <Button size="small" icon={<ReloadOutlined aria-hidden="true" />} onClick={props.onRetry}>
          重试
        </Button>
      }
    />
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
          <Typography.Title level={2} className={styles.sectionTitle}>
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
