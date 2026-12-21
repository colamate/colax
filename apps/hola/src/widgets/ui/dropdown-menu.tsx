/**
 * @name dropdown-menu.tsx
 * @description 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Menu as BaseMenu } from '@base-ui/react/menu'
import { Check } from 'lucide-react'
import type { ComponentProps, ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/dropdown-menu.module.css'

export const DropdownMenu = BaseMenu.Root

/** 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。 */
export function DropdownMenuTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BaseMenu.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BaseMenu.Trigger render={children as ReactElement} {...props} />
  }
  return <BaseMenu.Trigger {...props}>{children}</BaseMenu.Trigger>
}

/** 菜单浮层；`align`、`side` 与 `sideOffset` 交给 Positioner。 */
export function DropdownMenuContent({
  className,
  align = 'start',
  side = 'bottom',
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof BaseMenu.Popup> & {
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'right' | 'bottom' | 'left'
  sideOffset?: number
}) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner
        align={align}
        side={side}
        sideOffset={sideOffset}
        className={overlay.positioner}
      >
        <BaseMenu.Popup
          className={cx('wgt-DropdownMenuContent', overlay.menuPopup, className)}
          {...props}
        >
          {children}
        </BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  )
}

/** 菜单分组容器。 */
export function DropdownMenuGroup(props: ComponentProps<typeof BaseMenu.Group>) {
  return <BaseMenu.Group {...props} />
}

/** 分组标题；只做视觉分组，不参与键盘选择。 */
export function DropdownMenuLabel({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.GroupLabel>) {
  return (
    <BaseMenu.GroupLabel
      className={cx('wgt-DropdownMenuLabel', styles.groupLabel, className)}
      {...props}
    />
  )
}

/** 单选组；选中值与 `DropdownMenuRadioItem` 的 `value` 对应。 */
export function DropdownMenuRadioGroup(props: ComponentProps<typeof BaseMenu.RadioGroup>) {
  return <BaseMenu.RadioGroup {...props} />
}

/** 单选菜单项；图标在左，选中勾在右，与侧栏视图选项菜单一致。 */
export function DropdownMenuRadioItem({
  className,
  children,
  icon,
  ...props
}: ComponentProps<typeof BaseMenu.RadioItem> & { icon?: ReactElement }) {
  return (
    <BaseMenu.RadioItem
      className={cx('wgt-DropdownMenuRadioItem', overlay.menuItem, styles.radioItem, className)}
      {...props}
    >
      {icon !== undefined && <span className={styles.radioIcon}>{icon}</span>}
      <span className={styles.radioLabel}>{children}</span>
      <BaseMenu.RadioItemIndicator className={styles.radioIndicator}>
        <Check />
      </BaseMenu.RadioItemIndicator>
    </BaseMenu.RadioItem>
  )
}

/** 菜单项；把旧的 `onSelect` 语义映射到 Base UI 的点击。 */
export function DropdownMenuItem({
  className,
  inset,
  variant = 'default',
  onSelect,
  onClick,
  ...props
}: ComponentProps<typeof BaseMenu.Item> & {
  inset?: boolean
  variant?: 'default' | 'danger'
  onSelect?: ComponentProps<typeof BaseMenu.Item>['onClick']
}) {
  return (
    <BaseMenu.Item
      className={cx(
        'wgt-DropdownMenuItem',
        overlay.menuItem,
        inset === true && styles.inset,
        variant === 'danger' && overlay.dangerItem,
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        onSelect?.(event)
      }}
      {...props}
    />
  )
}

/** 可勾选菜单项。 */
export function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: ComponentProps<typeof BaseMenu.CheckboxItem>) {
  return (
    <BaseMenu.CheckboxItem
      className={cx(
        'wgt-DropdownMenuCheckboxItem',
        overlay.menuItem,
        styles.checkboxItem,
        className,
      )}
      checked={checked}
      {...props}
    >
      <span className={styles.checkSlot}>
        <BaseMenu.CheckboxItemIndicator>
          <Check />
        </BaseMenu.CheckboxItemIndicator>
      </span>
      {children}
    </BaseMenu.CheckboxItem>
  )
}

/** 菜单分隔线。 */
export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.Separator>) {
  return (
    <BaseMenu.Separator
      className={cx('wgt-DropdownMenuSeparator', overlay.menuSeparator, className)}
      {...props}
    />
  )
}
