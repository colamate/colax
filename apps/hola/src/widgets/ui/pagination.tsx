/**
 * @name pagination.tsx
 * @description 简洁分页器；总页数由 total / pageSize 推导。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@widget/ui/button'
import styles from '@widget/ui/pagination.module.css'

/** 简洁分页器；总页数由 total / pageSize 推导。 */
export function Pagination(props: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(props.total / props.pageSize))
  return (
    <div className={`wgt-Pagination ${styles.pagination}`}>
      <span>
        共 {props.total} 条 · 第 {props.page} / {pages} 页
      </span>
      <div className={styles.actions}>
        <Button
          variant="outline"
          size="sm"
          disabled={props.page <= 1}
          onClick={() => props.onPageChange(props.page - 1)}
        >
          <ChevronLeft />
          上一页
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={props.page >= pages}
          onClick={() => props.onPageChange(props.page + 1)}
        >
          下一页
          <ChevronRight />
        </Button>
      </div>
    </div>
  )
}
