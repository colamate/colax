/**
 * @name color-contrast.ts
 * @description 主题颜色可读性校验：按 WCAG 相对亮度计算前景/背景对比度。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16) / 255
}

function linear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const red = linear(channel(hex, 1))
  const green = linear(channel(hex, 3))
  const blue = linear(channel(hex, 5))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/**
 * 计算两个十六进制颜色的 WCAG 对比度。
 *
 * @param foreground 前景色 `#rrggbb`
 * @param background 背景色 `#rrggbb`
 * @returns 对比度（1–21），普通文本建议 ≥ 4.5
 */
export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground)
  const b = luminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** 判断十六进制颜色在白底/浅色画布上是否满足普通文本 AA 对比度。 */
export function passesTextContrast(color: string): boolean {
  return contrastRatio(color, '#ffffff') >= 4.5 && contrastRatio(color, '#f5f5f7') >= 4.5
}
