/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useRef, useState, type ReactElement } from 'react'

import { Copy, MoreHorizontal, Pencil, RotateCcw, Archive, Trash2 } from 'lucide-react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Checkbox } from '@/widgets/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/widgets/ui/dropdown-menu'
import { cn } from '@/widgets/lib/cn'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import type { GroupableSession } from '../../../widgets/lib/session-groups'

/**
 * 会话行：标题不加粗；已归档会话置灰并追加徽标，右侧「更多」里放重命名与删除。
 * 悬停时操作按钮替代更新时间（对齐 Harness 行内操作语义）；触屏设备不展示时间。
 * 选中行挂载或被选中时滚动到可见区域；双击标题直接重命名。
 */
export function SessionRow(props: {
  item: GroupableSession
  selected: boolean
  selectMode: boolean
  checked: boolean
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onRename(id: string): void
  onCopyId(id: string): void
  onArchive(id: string): void
  onUnarchive(id: string): void
  onDelete(id: string): void
}): ReactElement {
  const rowRef = useRef<HTMLDivElement>(null)
  const archived = props.item.status === 'archived'

  useEffect(() => {
    if (props.selected) {
      rowRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [props.selected])

  return (
    <div
      ref={rowRef}
      className={cn(
        'group relative flex h-8 items-center gap-1 rounded-[12px] transition-colors hover:bg-accent',
        props.selected && 'bg-accent',
        archived && 'opacity-60',
      )}
    >
      {props.selectMode && (
        <Checkbox
          className="ml-2"
          checked={props.checked}
          onCheckedChange={(value) => props.onCheck(props.item.id, value === true)}
          aria-label={`选择 ${props.item.title}`}
        />
      )}
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 text-left"
        onClick={() => props.onSelect(props.item.id)}
        onDoubleClick={() => props.onRename(props.item.id)}
        title={props.item.title}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <MarqueeTitle title={props.item.title} />
          {archived && (
            <Badge variant="outline" className="shrink-0 text-[10px]">
              已归档
            </Badge>
          )}
        </span>
        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground [@media(hover:hover)]:group-hover:hidden [@media(hover:hover)]:group-has-[button:focus-visible]:hidden [@media(hover:none)]:hidden">
          {new Date(props.item.updatedAt).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </button>
      {!props.selectMode && (
        <div className="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center rounded-[10px] bg-accent px-0.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-has-[button:focus-visible]:pointer-events-auto group-has-[button:focus-visible]:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 rounded-[8px] text-muted-foreground hover:bg-background/60 hover:text-foreground"
                aria-label={archived ? '取消归档' : '归档会话'}
                onClick={() =>
                  archived ? props.onUnarchive(props.item.id) : props.onArchive(props.item.id)
                }
              >
                {archived ? <RotateCcw className="size-3.5" /> : <Archive className="size-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{archived ? '取消归档' : '归档会话'}</TooltipContent>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 rounded-[8px] text-muted-foreground hover:bg-background/60 hover:text-foreground"
                aria-label={`更多操作 ${props.item.title}`}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => props.onRename(props.item.id)}>
                <Pencil />
                重命名
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => props.onCopyId(props.item.id)}>
                <Copy />
                复制会话 ID
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {archived ? (
                <DropdownMenuItem onSelect={() => props.onUnarchive(props.item.id)}>
                  <RotateCcw />
                  取消归档
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => props.onArchive(props.item.id)}>
                  <Archive />
                  归档会话
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() => props.onDelete(props.item.id)}
              >
                <Trash2 />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  )
}

/**
 * 悬停标题跑马灯：标题被截断时，指针停留滚动到远端展示全文，离开后回到开头。
 * 对齐 Harness 会话行标题的悬停揭示行为；不截断时保持静止。
 */
function MarqueeTitle(props: { title: string }): ReactElement {
  const textRef = useRef<HTMLSpanElement>(null)
  const [offset, setOffset] = useState(0)

  const start = (): void => {
    const node = textRef.current
    if (node !== null && node.scrollWidth > node.clientWidth) {
      setOffset(node.scrollWidth - node.clientWidth)
    }
  }

  return (
    <span
      ref={textRef}
      className="block truncate text-[14px] transition-transform duration-500"
      style={
        offset > 0 ? { transform: `translateX(-${offset}px)`, textOverflow: 'clip' } : undefined
      }
      onMouseEnter={start}
      onMouseLeave={() => setOffset(0)}
    >
      {props.title}
    </span>
  )
}
