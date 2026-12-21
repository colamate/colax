/**
 * @name select.tsx
 * @description 从 SelectItem 子树提取选项，供 Base UI 渲染选中项文本。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Select as BaseSelect } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import {
  Children,
  isValidElement,
  useMemo,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react'

import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/select.module.css'

interface SelectOption {
  value: string
  label: string
}

/** 从 SelectItem 子树提取选项，供 Base UI 渲染选中项文本。 */
function collectOptions(children: ReactNode, output: SelectOption[] = []): SelectOption[] {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    const element = child as ReactElement<{ value?: string; children?: ReactNode }>
    if (element.type === SelectItem && typeof element.props.value === 'string') {
      output.push({ value: element.props.value, label: textOf(element.props.children) })
      return
    }
    if (element.type === SelectContent || element.type === SelectGroup) {
      collectOptions(element.props.children, output)
    }
  })
  return output
}

function textOf(children: ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(textOf).join('')
  if (isValidElement(children)) {
    return textOf((children.props as { children?: ReactNode }).children)
  }
  return ''
}

type BaseSelectRootProps = ComponentProps<typeof BaseSelect.Root>

/** 选择器根；自动把 SelectItem 子节点转换成 Base UI 需要的 `items`。 */
export function Select<Value extends string = string>({
  children,
  items,
  onValueChange,
  ...props
}: Omit<BaseSelectRootProps, 'items' | 'onValueChange'> & {
  items?: SelectOption[]
  onValueChange?: (value: Value, eventDetails: unknown) => void
}) {
  const options = useMemo(() => items ?? collectOptions(children as ReactNode), [items, children])
  return (
    <BaseSelect.Root
      items={options}
      onValueChange={onValueChange as BaseSelectRootProps['onValueChange']}
      {...props}
    >
      {children}
    </BaseSelect.Root>
  )
}

export const SelectGroup = BaseSelect.Group
export const SelectValue = BaseSelect.Value

/** 选择触发器。 */
export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Trigger>) {
  return (
    <BaseSelect.Trigger className={cx('wgt-SelectTrigger', styles.trigger, className)} {...props}>
      {children}
      <BaseSelect.Icon className={styles.icon}>
        <ChevronDown />
      </BaseSelect.Icon>
    </BaseSelect.Trigger>
  )
}

/** 下拉浮层。 */
export function SelectContent({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Popup>) {
  return (
    <BaseSelect.Portal>
      <BaseSelect.Positioner
        alignItemWithTrigger={false}
        sideOffset={4}
        className={overlay.positioner}
      >
        <BaseSelect.Popup className={cx('wgt-SelectContent', styles.popup, className)} {...props}>
          <BaseSelect.List className={styles.list}>{children}</BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  )
}

/** 选项分组标题。 */
export function SelectLabel({ className, ...props }: ComponentProps<typeof BaseSelect.GroupLabel>) {
  return (
    <BaseSelect.GroupLabel
      className={cx('wgt-SelectLabel', styles.groupLabel, className)}
      {...props}
    />
  )
}

/** 选项；自动带选中指示器。 */
export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Item>) {
  return (
    <BaseSelect.Item className={cx('wgt-SelectItem', styles.item, className)} {...props}>
      <BaseSelect.ItemIndicator className={styles.itemIndicator}>
        <Check />
      </BaseSelect.ItemIndicator>
      <BaseSelect.ItemText className={styles.itemText}>{children}</BaseSelect.ItemText>
    </BaseSelect.Item>
  )
}

/** 选项分隔线。 */
export function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.Separator>) {
  return (
    <BaseSelect.Separator
      className={cx('wgt-SelectSeparator', styles.separator, className)}
      {...props}
    />
  )
}
