/**
 * @name provider-icons.tsx
 * @description 供应商标识：模型厂商的抽象标识（示意图形，非官方商标）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement, SVGProps } from 'react'

/**
 * 供应商标识：模型厂商的抽象标识（示意图形，非官方商标）。
 *
 * lucide 没有厂商 Logo，这里用 24 网格 / 2px 圆角描边自绘，
 * 与 lucide 视觉对齐；颜色继承 `currentColor`，随主题自动适配。
 * 新增供应商时按同一画布规范补一个 `Provider*Icon` 并在注册表登记。
 */

/** 供应商标识统一画布：与 lucide 同规范的描边容器。 */
function ProviderSvg(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    />
  )
}

/**
 * OpenAI 抽象标识：六瓣花形。
 *
 * @param props 透传给 `svg` 的属性
 */
export function ProviderOpenaiIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  const petals = [0, 60, 120, 180, 240, 300]
  return (
    <ProviderSvg {...props}>
      {petals.map((deg) => (
        <ellipse key={deg} cx="12" cy="7.6" rx="3.1" ry="4.4" transform={`rotate(${deg} 12 12)`} />
      ))}
    </ProviderSvg>
  )
}

/**
 * Anthropic 抽象标识：A 形。
 *
 * @param props 透传给 `svg` 的属性
 */
export function ProviderAnthropicIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <ProviderSvg {...props}>
      <path d="M6.5 19.5 12 4.5l5.5 15" />
      <path d="M8.8 14h6.4" />
    </ProviderSvg>
  )
}

/**
 * DeepSeek 抽象标识：D 形 + 波浪线。
 *
 * @param props 透传给 `svg` 的属性
 */
export function ProviderDeepseekIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <ProviderSvg {...props}>
      <path d="M7 4.5h4a6 6 0 0 1 0 12H7z" />
      <path d="M4 20.5c1.6 0 1.6-1.2 3.2-1.2s1.6 1.2 3.2 1.2 1.6-1.2 3.2-1.2 1.6 1.2 3.2 1.2 1.6-1.2 3.2-1.2" />
    </ProviderSvg>
  )
}

/**
 * OpenRouter 抽象标识：网关路由（双节点 + 回路）。
 *
 * @param props 透传给 `svg` 的属性
 */
export function ProviderOpenrouterIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <ProviderSvg {...props}>
      <circle cx="5.5" cy="18.5" r="2" />
      <circle cx="18.5" cy="5.5" r="2" />
      <path d="M7.5 18.5H14a3.5 3.5 0 0 0 0-7h-3.5a3.5 3.5 0 0 1 0-7h8" />
    </ProviderSvg>
  )
}

/**
 * Ollama / 本地模型抽象标识：层叠方块。
 *
 * @param props 透传给 `svg` 的属性
 */
export function ProviderOllamaIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <ProviderSvg {...props}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="m4 7.5 8 4.5 8-4.5" />
      <path d="M12 12v9" />
    </ProviderSvg>
  )
}

/**
 * 通用 OpenAI 兼容网关标识：六边形 + 中心点。
 *
 * @param props 透传给 `svg` 的属性
 */
export function ProviderCustomIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <ProviderSvg {...props}>
      <path d="m12 2.8 7.8 4.5v9L12 21.2l-7.8-4.5v-9z" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </ProviderSvg>
  )
}
