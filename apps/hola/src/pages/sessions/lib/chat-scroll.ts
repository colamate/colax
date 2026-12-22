/**
 * @name chat-scroll.ts
 * @description 会话滚动跟随的纯函数判定：贴底阈值与程序化滚动识别。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 距底部小于该像素值时视为仍在跟随尾部输出。 */
export const FOLLOW_THRESHOLD_PX = 64

/** 滚动容器的最小度量。 */
export interface ScrollMetrics {
  readonly scrollTop: number
  readonly clientHeight: number
  readonly scrollHeight: number
}

/**
 * 计算当前滚动位置距底部的像素距离。
 *
 * @param metrics 滚动容器度量
 * @returns 非负距离；内容不足以滚动时为 0
 */
export function distanceFromBottom(metrics: ScrollMetrics): number {
  return Math.max(0, metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight)
}

/**
 * 是否处于底部跟随区。
 *
 * @param metrics 滚动容器度量
 * @param threshold 贴底阈值，默认 64px
 * @returns 处于阈值内返回 true
 */
export function isNearBottom(metrics: ScrollMetrics, threshold = FOLLOW_THRESHOLD_PX): boolean {
  return distanceFromBottom(metrics) < threshold
}

/**
 * 本次滚动是否来自我们自己设置的自动贴底。
 * 流式增量可能在 scroll 事件派发前继续长高，不能用当前 near 结果反推用户意图。
 *
 * @param scrollTop 事件时的 scrollTop
 * @param expectedTop 自动贴底后记录的 scrollTop；未记录时为 null
 * @returns 与预期位置相差不超过 1px 时视为程序化滚动
 */
export function isProgrammaticScroll(scrollTop: number, expectedTop: number | null): boolean {
  return expectedTop !== null && Math.abs(scrollTop - expectedTop) <= 1
}
