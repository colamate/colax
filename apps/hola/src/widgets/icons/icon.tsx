/**
 * @name icon.tsx
 * @description 全系统统一图标出口（iconfont）：按名取图、尺寸走令牌、颜色继承。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import { ICONS } from '@widget/icons/registry'
import type { IconProps } from '@widget/icons/types'
import styles from '@widget/icons/icon.module.css'

/**
 * 全系统统一图标出口（iconfont）：按名取图、尺寸走令牌、颜色继承。
 *
 * 用法：`<Icon name="trash" />`、`<Icon name="loading" spin />`、
 * 按钮内嵌：`<Icon name="plus" size="inherit" />`。
 *
 * @param props 图标属性，见 `IconProps`
 */
export function Icon(props: IconProps): ReactElement {
  const Cmp = ICONS[props.name]
  return (
    <span
      className={cx(
        'wgt-Icon',
        styles.icon,
        props.size === 'xs' && styles.xs,
        props.size === 'inherit' && styles.inherit,
        props.spin === true && styles.spin,
        props.className,
      )}
      role={props.label === undefined ? undefined : 'img'}
      aria-label={props.label}
      aria-hidden={props.label === undefined ? true : undefined}
      data-motion-essential={props.spin === true ? '' : undefined}
    >
      <Cmp />
    </span>
  )
}
