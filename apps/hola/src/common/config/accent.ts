/**
 * @name accent.ts
 * @description 强调色派生令牌：主色、柔光底与反白文字。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 强调色派生令牌：主色、柔光底与反白文字。 */
export interface AccentTokens {
  accent: string
  soft: string
  fg: string
}

const FALLBACK = '#4176e6'

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16)
}

/** sRGB 单通道线性化。 */
function linear(value: number): number {
  const normalized = value / 255
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

/** sRGB 相对亮度，用于挑选可读的前景色。 */
function luminance(red: number, green: number, blue: number): number {
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

/**
 * 把偏好里的强调色展开成组件使用的三个令牌。
 * 柔光底按明暗主题取不同透明度；前景色按相对亮度切换，
 * 与默认令牌一致：中深色用白字，浅色用深字。
 *
 * @param color 形如 `#4176e6` 的颜色；非法值回退默认蓝
 * @param dark 当前是否暗色主题
 * @returns 强调色、柔光底与前景色
 */
export function accentTokens(color: string, dark: boolean): AccentTokens {
  const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : FALLBACK
  const red = channel(accent, 1)
  const green = channel(accent, 3)
  const blue = channel(accent, 5)
  const alpha = dark ? 0.16 : 0.1
  const light = luminance(red, green, blue)
  return {
    accent,
    soft: `rgba(${String(red)}, ${String(green)}, ${String(blue)}, ${String(alpha)})`,
    fg: light > 0.23 ? '#0f1115' : '#ffffff',
  }
}
