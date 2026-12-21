/**
 * @name tabs.tsx
 * @description 标签栏容器。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/tabs.module.css'

export const Tabs = BaseTabs.Root

/** 标签栏容器。 */
export function TabsList({ className, ...props }: ComponentProps<typeof BaseTabs.List>) {
  return <BaseTabs.List className={cx('wgt-TabsList', styles.list, className)} {...props} />
}

/** 单个标签。 */
export function TabsTrigger({ className, ...props }: ComponentProps<typeof BaseTabs.Tab>) {
  return <BaseTabs.Tab className={cx('wgt-TabsTrigger', styles.trigger, className)} {...props} />
}

/** 标签内容面板。 */
export function TabsContent({ className, ...props }: ComponentProps<typeof BaseTabs.Panel>) {
  return <BaseTabs.Panel className={cx('wgt-TabsContent', styles.content, className)} {...props} />
}
