/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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

import { cn } from '@/widgets/lib/cn'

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
    <BaseSelect.Trigger
      className={cn(
        'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:truncate',
        className,
      )}
      {...props}
    >
      {children}
      <BaseSelect.Icon>
        <ChevronDown className="size-4 opacity-50" />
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
        className="z-50 select-none outline-none"
      >
        <BaseSelect.Popup
          className={cn(
            'max-h-72 min-w-[var(--anchor-width)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg transition-[scale,opacity] duration-100 ease-out data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0',
            className,
          )}
          {...props}
        >
          <BaseSelect.List className="scroll-py-6 overflow-y-auto p-1">{children}</BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  )
}

export function SelectLabel({ className, ...props }: ComponentProps<typeof BaseSelect.GroupLabel>) {
  return (
    <BaseSelect.GroupLabel
      className={cn('px-2 py-1.5 text-xs font-medium text-muted-foreground', className)}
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
    <BaseSelect.Item
      className={cn(
        'relative grid cursor-default select-none grid-cols-[1rem_1fr] items-center gap-2 rounded-md py-1.5 pl-2 pr-2 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <BaseSelect.ItemIndicator className="col-start-1">
        <Check className="size-4" />
      </BaseSelect.ItemIndicator>
      <BaseSelect.ItemText className="col-start-2">{children}</BaseSelect.ItemText>
    </BaseSelect.Item>
  )
}

export function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.Separator>) {
  return <BaseSelect.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}
