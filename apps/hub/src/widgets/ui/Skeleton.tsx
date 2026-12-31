/**
 * @name Skeleton.tsx
 * @description Hub 加载骨架与必要加载指示器，标记 data-motion-essential。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import styles from './Skeleton.module.css'

export interface SkeletonProps {
  /** 骨架卡片数量。 */
  count?: number
}

/**
 * 渲染列表骨架屏；`prefers-reduced-motion` 下仍保留必要加载动画。
 *
 * @param props 卡片数量
 * @returns 骨架屏容器
 */
export function Skeleton({ count = 6 }: SkeletonProps) {
  return (
    <div role="status" aria-label="加载中" data-motion-essential className={styles.cards}>
      {Array.from({ length: count }, (_, index) => (
        <div className={styles.card} key={index}>
          <div className={`${styles.skeleton} ${styles.title}`} />
          <div className={`${styles.skeleton} ${styles.line}`} />
          <div className={`${styles.skeleton} ${styles.line}`} style={{ width: '72%' }} />
          <div className={`${styles.skeleton} ${styles.line}`} style={{ width: '48%' }} />
        </div>
      ))}
    </div>
  )
}
