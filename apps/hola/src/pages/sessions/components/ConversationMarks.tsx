/**
 * @name ConversationMarks.tsx
 * @description 节点点击跳转时的顶部留白，避免目标轮次紧贴滚动区上沿。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type RefObject,
} from 'react'

import { cx } from '@widget/lib/cx'
import type { ConversationMark } from '@pages/sessions/lib/conversation-marks'
import styles from '@pages/sessions/components/ConversationMarks.module.css'

/** 节点点击跳转时的顶部留白，避免目标轮次紧贴滚动区上沿。 */
const JUMP_OFFSET = 16
/** 预览卡半高，用于把卡片夹在轨道的可见范围内。 */
const PREVIEW_HALF_HEIGHT = 56

/** 滚动定位选择器：轮次块由 MessageThread 写入 data-turn-key。 */
function turnSelector(key: string): string {
  return `[data-turn-key="${key}"]`
}

/**
 * 会话节点轨：默认展示点状节点，悬停/聚焦时类似 macOS Dock 放大相邻点，
 * 并在左侧浮出会话标题与当前轮次摘要；点击节点滚动到对应轮次。
 *
 * @param props.items 已过滤并超过阈值的节点数据
 * @param props.sessionTitle 当前会话标题，展示在预览卡片顶部
 * @param props.scrollRef 消息滚动容器引用
 */
export function ConversationMarks(props: {
  items: readonly ConversationMark[]
  sessionTitle: string
  scrollRef: RefObject<HTMLDivElement | null>
}): ReactElement | null {
  const [preview, setPreview] = useState<{ key: string; top: number } | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const previewId = useId()
  const markKeySignature = props.items.map((item) => item.key).join('|')
  const itemsRef = useRef(props.items)
  itemsRef.current = props.items

  // 滚动时找出视口阅读锚点最近的轮次，让当前节点保持高亮。
  // 仅在轮次集合变化时重绑监听，流式增量不会反复重建 scroll 监听。
  useEffect(() => {
    const root = props.scrollRef.current
    if (root === null || itemsRef.current.length === 0) return undefined
    let frame = 0
    const update = (): void => {
      const rootRect = root.getBoundingClientRect()
      const anchor = rootRect.top + Math.min(rootRect.height * 0.35, 180)
      let best: { key: string; distance: number } | null = null
      for (const item of itemsRef.current) {
        const target = root.querySelector<HTMLElement>(turnSelector(item.key))
        if (target === null) continue
        const distance = Math.abs(target.getBoundingClientRect().top - anchor)
        if (best === null || distance < best.distance) best = { key: item.key, distance }
      }
      setActiveKey(best?.key ?? null)
    }
    const onScroll = (): void => {
      if (frame !== 0) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        update()
      })
    }
    update()
    root.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      root.removeEventListener('scroll', onScroll)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [markKeySignature, props.scrollRef])

  const showPreview = (key: string, element: HTMLElement): void => {
    const rail = railRef.current
    if (rail === null) return
    const railRect = rail.getBoundingClientRect()
    const markRect = element.getBoundingClientRect()
    const rawTop = markRect.top + markRect.height / 2 - railRect.top
    const maxTop = Math.max(PREVIEW_HALF_HEIGHT, railRect.height - PREVIEW_HALF_HEIGHT)
    const top = Math.min(Math.max(rawTop, PREVIEW_HALF_HEIGHT), maxTop)
    setPreview({ key, top })
  }

  const jumpTo = (item: ConversationMark): void => {
    const root = props.scrollRef.current
    if (root === null) return
    const target = root.querySelector<HTMLElement>(turnSelector(item.key))
    if (target === null) return
    const top =
      target.getBoundingClientRect().top -
      root.getBoundingClientRect().top +
      root.scrollTop -
      JUMP_OFFSET
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    root.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' })
    setActiveKey(item.key)
  }

  if (props.items.length === 0) return null
  const previewIndex =
    preview === null ? -1 : props.items.findIndex((item) => item.key === preview.key)
  const previewItem = previewIndex === -1 ? undefined : props.items[previewIndex]
  const title = props.sessionTitle.trim()

  return (
    <div className={`wgt-ConversationMarks ${styles.slot}`} data-testid="conversation-marks">
      <div
        ref={railRef}
        className={styles.rail}
        onMouseLeave={() => setPreview(null)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPreview(null)
        }}
      >
        <div className={styles.scroller} onScroll={() => setPreview(null)}>
          {props.items.map((item, index) => (
            <button
              key={item.key}
              type="button"
              className={cx(styles.mark, activeKey === item.key && styles.markActive)}
              data-testid="conversation-mark"
              aria-label={`跳转到第 ${index + 1} 轮：${item.title}`}
              aria-current={activeKey === item.key ? 'true' : undefined}
              aria-describedby={preview?.key === item.key ? previewId : undefined}
              onMouseEnter={(event) => showPreview(item.key, event.currentTarget)}
              onFocus={(event) => showPreview(item.key, event.currentTarget)}
              onClick={() => jumpTo(item)}
            >
              <span className={styles.dot} />
            </button>
          ))}
        </div>
        {preview !== null && previewItem !== undefined && (
          <div
            id={previewId}
            role="tooltip"
            className={styles.preview}
            data-testid="conversation-mark-preview"
            style={{ '--preview-top': `${preview.top}px` } as CSSProperties}
          >
            <div className={styles.previewMeta}>
              {title === '' ? '' : `${title} · `}第 {previewIndex + 1} 轮
            </div>
            <div className={styles.previewTitle}>{previewItem.title}</div>
            <div className={styles.previewSummary}>{previewItem.summary}</div>
          </div>
        )}
      </div>
    </div>
  )
}
