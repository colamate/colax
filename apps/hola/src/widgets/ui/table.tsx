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
    <div className={`wgt-Table ${styles.wrapper}`}>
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

/** 表头单元格。 */
export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return <th className={cx(styles.head, className)} {...props} />
}

/** 数据单元格。 */
export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cx(styles.cell, className)} {...props} />
}

/** 表格标题。 */
export function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
  return <caption className={cx(styles.caption, className)} {...props} />
}
