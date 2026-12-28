/**
 * @name overlayConfig.ts
 * @description 统一弹框与抽屉的 Ant Design 全局配置：圆角、描边、留白、标题与底部操作区。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ConfigProviderProps } from 'antd'

import styles from '@widget/module/overlay/overlay.module.css'

/** 所有 Modal 的统一外观：居中浮层、16px 圆角、细描边、滚动内容区与底部操作条。 */
export const overlayModalConfig: NonNullable<ConfigProviderProps['modal']> = {
  centered: true,
  className: styles.modalRoot,
  classNames: {
    container: styles.modalContainer,
    header: styles.modalHeader,
    title: styles.modalTitle,
    body: styles.modalBody,
    footer: styles.modalFooter,
    close: styles.modalClose,
    mask: styles.modalMask,
  },
  styles: {
    container: {
      borderRadius: 'var(--r-lg)',
      border: '1px solid var(--c-border)',
      boxShadow: 'var(--shadow-lg)',
      padding: 0,
      overflow: 'hidden',
      backgroundColor: 'var(--c-surface)',
    },
    header: {
      padding: 'var(--sp-5) var(--sp-12) 0 var(--sp-6)',
      marginBottom: 0,
      borderBottom: 'none',
      backgroundColor: 'transparent',
    },
    title: {
      fontSize: 'var(--fs-title)',
      fontWeight: 600,
      lineHeight: 'var(--lh-tight)',
      letterSpacing: '-0.01em',
      color: 'var(--c-fg)',
    },
    body: {
      padding: 'var(--sp-4) var(--sp-6) var(--sp-5)',
      fontSize: 'var(--fs-base)',
      lineHeight: 'var(--lh-body)',
      color: 'var(--c-fg)',
      maxHeight: 'min(64vh, 620px)',
      overflowY: 'auto',
    },
    footer: {
      padding: 'var(--sp-4) var(--sp-6)',
      marginTop: 0,
      borderTop: '1px solid var(--c-border)',
      backgroundColor: 'var(--c-surface-2)',
      display: 'flex',
      justifyContent: 'flex-end',
      gap: 'var(--sp-2)',
    },
    close: {
      top: 'var(--sp-4)',
      insetInlineEnd: 'var(--sp-4)',
      width: 'var(--icon-btn)',
      height: 'var(--icon-btn)',
      borderRadius: 'var(--r-full)',
      color: 'var(--c-fg-2)',
      backgroundColor: 'transparent',
    },
  },
}

/** 所有 Drawer 的统一外观：离边浮动的圆角面板、固定头部底部与独立滚动正文。 */
export const overlayDrawerConfig: NonNullable<ConfigProviderProps['drawer']> = {
  className: styles.drawerRoot,
  classNames: {
    wrapper: styles.drawerWrapper,
    section: styles.drawerSection,
    header: styles.drawerHeader,
    title: styles.drawerTitle,
    body: styles.drawerBody,
    footer: styles.drawerFooter,
    close: styles.drawerClose,
    mask: styles.drawerMask,
  },
  styles: {
    section: {
      borderRadius: 'var(--r-lg)',
      border: '1px solid var(--c-border)',
      boxShadow: 'var(--shadow-lg)',
      overflow: 'hidden',
      backgroundColor: 'var(--c-surface)',
    },
    header: {
      padding: 'var(--sp-5) var(--sp-6)',
      borderBottom: '1px solid var(--c-border)',
      backgroundColor: 'var(--c-surface)',
    },
    title: {
      fontSize: 'var(--fs-title)',
      fontWeight: 600,
      lineHeight: 'var(--lh-tight)',
      letterSpacing: '-0.01em',
      color: 'var(--c-fg)',
    },
    body: {
      padding: 'var(--sp-5) var(--sp-6)',
      backgroundColor: 'var(--c-surface)',
    },
    footer: {
      padding: 'var(--sp-4) var(--sp-6)',
      borderTop: '1px solid var(--c-border)',
      backgroundColor: 'var(--c-surface-2)',
    },
    close: {
      width: 'var(--icon-btn)',
      height: 'var(--icon-btn)',
      borderRadius: 'var(--r-full)',
      color: 'var(--c-fg-2)',
    },
  },
}
