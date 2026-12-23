/**
 * @name table.tsx
 * @description 表格容器（横向滚动）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/table.module.css'

/** 表格容器（横向滚动）。 */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className={styles.wrapper}>
      <table className={cx(styles.table, className)} {...props} />
    </div>
  )
}

/** 表头。 */
export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead className={cx(styles.headerRow, className)} {...props} />
}

/** 表体。 */
export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={className} {...props} />
}

/** 表格行。 */
export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cx(styles.row, className)} {...props} />
}

type TableAlign = 'left' | 'center' | 'right'

const ALIGN_CLASS: Record<TableAlign, string | undefined> = {
  left: undefined,
  center: styles.alignCenter,
  right: styles.alignRight,
}

/** 表头单元格；`align` 控制列对齐，操作列固定右对齐。 */
export function TableHead({
  className,
  align = 'left',
  ...props
}: ComponentProps<'th'> & { align?: TableAlign }) {
  return <th className={cx(styles.head, ALIGN_CLASS[align], className)} {...props} />
}

/** 数据单元格；数值列可配合 `numeric` 使用等宽数字。 */
export function TableCell({
  className,
  align = 'left',
  numeric = false,
  ...props
}: ComponentProps<'td'> & { align?: TableAlign; numeric?: boolean }) {
  return (
    <td
      className={cx(styles.cell, ALIGN_CLASS[align], numeric && styles.numeric, className)}
      {...props}
    />
  )
}

/** 表格标题。 */
export function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
  return <caption className={cx(styles.caption, className)} {...props} />
}
