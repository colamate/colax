/**
 * @name session-ui-alignment.test.ts
 * @description 自动化测试：会话主区对齐 Codex 设计指南与 Harness 结构基线
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * 会话主区视觉回归：对齐 Harness conversation.session 后的关键几何与色彩契约。
 *
 * 用例读取组件 CSS 与 TSX，避免只靠人工比对截图；任何回退到旧尺寸/旧配色都会失败。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = join(HERE, '../../src')
const COMPONENTS = join(SRC, 'pages/sessions/components')

const tokens = readFileSync(join(SRC, 'common/styles/tokens.css'), 'utf8')
const sessionsCss = readFileSync(join(SRC, 'pages/sessions/sessions.module.css'), 'utf8')
const sessionsTsx = readFileSync(join(SRC, 'pages/sessions/sessions.tsx'), 'utf8')
const headerCss = readFileSync(join(COMPONENTS, 'SessionHeader.module.css'), 'utf8')
const tabsCss = readFileSync(join(COMPONENTS, 'SessionViewTabs.module.css'), 'utf8')
const threadCss = readFileSync(join(COMPONENTS, 'MessageThread.module.css'), 'utf8')
const processCss = readFileSync(join(COMPONENTS, 'ProcessRows.module.css'), 'utf8')
const composerCss = readFileSync(join(COMPONENTS, 'Composer.module.css'), 'utf8')
const messageThreadTsx = readFileSync(join(COMPONENTS, 'MessageThread.tsx'), 'utf8')
const turnViewTsx = readFileSync(join(COMPONENTS, 'TurnView.tsx'), 'utf8')
const processRowTsx = readFileSync(join(COMPONENTS, 'ProcessRowView.tsx'), 'utf8')
const marksTsx = readFileSync(join(COMPONENTS, 'ConversationMarks.tsx'), 'utf8')
const marksCss = readFileSync(join(COMPONENTS, 'ConversationMarks.module.css'), 'utf8')
const runningStatusTsx = readFileSync(join(COMPONENTS, 'RunningStatus.tsx'), 'utf8')
const runningStatusCss = readFileSync(join(COMPONENTS, 'RunningStatus.module.css'), 'utf8')
const spinnerCss = readFileSync(join(SRC, 'widgets/ui/spinner.module.css'), 'utf8')
const trajectoryToolbarCss = readFileSync(
  join(COMPONENTS, 'trajectory/TrajectoryToolbar.module.css'),
  'utf8',
)
const chatStreamTs = readFileSync(join(SRC, 'pages/sessions/module/chat/useChatStream.ts'), 'utf8')

/** 递归收集 Hola 源码里的 CSS Modules。 */
function collectModuleCss(root: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const full = join(root, entry.name)
    if (entry.isDirectory()) files.push(...collectModuleCss(full))
    else if (entry.name.endsWith('.module.css')) files.push(full)
  }
  return files
}

describe('会话主区对齐 Codex 设计指南', () => {
  it('三区宽度与字号采用 Codex 基准', () => {
    expect(tokens).toContain('--content-w: 768px')
    expect(tokens).toContain('--sidebar-w: clamp(240px, 300px, min(520px, calc(100vw - 320px)))')
    expect(tokens).toContain('--rightbar-w: 360px')
    expect(tokens).toContain('--fs-chat: 14px')
    expect(tokens).toContain('--fs-md: 13px')
  })

  it('用户气泡限制在内容列 70% 内，采用 22px 圆角与 28px 命中区', () => {
    expect(threadCss).toMatch(
      /\.userBubble\s*\{[^}]*max-width:\s*min\(calc\(var\(--content-w\) \* 0\.702\), 82%\)/s,
    )
    expect(threadCss).toMatch(/\.userBubble\s*\{[^}]*border-radius:\s*var\(--r-panel\)/s)
    expect(threadCss).toMatch(/\.userMeta\s*\{[^}]*min-height:\s*var\(--icon-btn\)/s)
    expect(threadCss).toMatch(/\.metaIcon\s*\{[^}]*width:\s*var\(--icon-btn\)/s)
    // 最新一轮的用户操作行常驻可见，旧轮次才依赖悬停。
    expect(threadCss).toContain('.turnBlock[data-last-turn] .userMeta')
  })

  it('过程头底线与回复正文 14px 行高对齐', () => {
    expect(processCss).toMatch(/\.turnHead\s*\{[^}]*border-bottom:\s*1px solid var\(--c-border\)/s)
    expect(processCss).toMatch(/\.turnToggle\s*\{[^}]*font-size:\s*var\(--fs-base\)/s)
    expect(processCss).toMatch(/\.reply\s*\{[^}]*font-size:\s*var\(--fs-chat\)/s)
    expect(processCss).toMatch(/\.reply\s*\{[^}]*line-height:\s*var\(--lh-loose\)/s)
    expect(processCss).toMatch(/\.turnMeta\s*\{[^}]*min-height:\s*var\(--icon-btn\)/s)
  })

  it('视图标签融入会话头并使用强调色选中态', () => {
    expect(sessionsCss).toMatch(/\.chrome\s*\{[^}]*border-bottom:\s*1px solid var\(--c-border\)/s)
    expect(sessionsTsx).toContain('data-testid="session-chrome"')
    expect(tabsCss).toMatch(/\.tabActive\s*\{[^}]*color:\s*var\(--c-accent\)/s)
    expect(tabsCss).toMatch(/\.tabActive::after\s*\{[^}]*background:\s*var\(--c-accent\)/s)
    // Codex 主工具栏高度 46px，头部操作按钮收敛到 28px。
    expect(headerCss).toMatch(/\.header\s*\{[^}]*min-height:\s*var\(--toolbar-h\)/s)
    expect(tokens).toContain('--toolbar-h: 46px')
    expect(
      readFileSync(join(COMPONENTS, 'SessionHeader.tsx'), 'utf8').match(/size="iconSm"/g)?.length,
    ).toBeGreaterThanOrEqual(4)
  })

  it('输入区与消息列同轴，顶部渐变融入滚动内容', () => {
    expect(sessionsCss).toMatch(
      /\.composerInner\s*\{[^}]*max-width:\s*calc\(var\(--content-w\) \+ var\(--sp-8\)\)/s,
    )
    expect(sessionsCss).toMatch(/\.composerFooter\s*\{[^}]*linear-gradient/s)
    expect(sessionsCss).toMatch(/\.composerFooter\s*\{[^}]*pointer-events:\s*none/s)
    expect(composerCss).toMatch(/\.composerHero \.textarea\s*\{[^}]*min-height:\s*52px/s)
    expect(composerCss).toMatch(/\.send\s*\{[^}]*width:\s*var\(--ctrl-h-sm\)/s)
  })

  it('轮次头与过程组点击使用展开收起动画，不继承按钮按压缩放', () => {
    expect(processCss).toMatch(
      /\.turnToggle\.turnToggle:active:not\(:disabled\)\s*\{[^}]*animation:\s*none/s,
    )
    expect(processCss).toMatch(
      /\.groupHead\.groupHead:active:not\(:disabled\)\s*\{[^}]*animation:\s*none/s,
    )
    expect(processCss).toMatch(/\.turnCollapse\s*\{[^}]*grid-template-rows:\s*0fr/s)
    expect(processCss).toMatch(/\.turnCollapseOpen\s*\{[^}]*grid-template-rows:\s*1fr/s)
    expect(processCss).toMatch(
      /\.groupReveal,\s*\.processBodyReveal\s*\{[^}]*grid-template-rows:\s*0fr/s,
    )
    expect(processCss).toMatch(
      /\.groupRevealOpen,\s*\.processBodyRevealOpen\s*\{[^}]*grid-template-rows:\s*1fr/s,
    )
    expect(turnViewTsx).toContain('styles.turnCollapse')
    expect(readFileSync(join(COMPONENTS, 'ProcessGroupView.tsx'), 'utf8')).toContain(
      'styles.groupReveal',
    )
  })

  it('运行中只保留一个稳定状态，过程进度不重复播报', () => {
    // 轮次未完成时不显示过程头、耗时页脚与工具计数，避免与尾部状态互相覆盖。
    expect(turnViewTsx).toMatch(/const showHead\s*=\s*turn\.completed &&/s)
    expect(turnViewTsx).toContain('{turn.completed && (')
    // 过程行不再渲染“运行中”chip；失败标记仍然保留。
    expect(processRowTsx).not.toContain('runningChip')
    expect(processRowTsx).not.toContain('运行中')
    expect(processRowTsx).toContain('failedChip')
    // 尾部文案由纯函数统一生成，不再依赖会随思考/工具/回复切换的 activity。
    expect(messageThreadTsx).toContain('runningLabel(props.conversation, now)')
    expect(messageThreadTsx).not.toContain('props.activity')
    expect(chatStreamTs).not.toContain('setActivity')
    expect(sessionsTsx).not.toContain('liveActivityLabel')
    // 命令类 notice 不再把原始 `/compact` 等命令名放进页头徽标。
    expect(sessionsTsx).toContain("part.message.notice.kind !== 'command'")
  })

  it('运行中图标旋转、文字渐变闪光且动画不被 CSS Modules 改名', () => {
    expect(runningStatusTsx).toContain('data-motion-essential')
    expect(runningStatusTsx).toContain('data-testid="running-indicator"')
    expect(runningStatusTsx).toContain('data-testid="running-label"')

    expect(runningStatusCss).toContain('@keyframes running-spin')
    expect(runningStatusCss).toMatch(/\.arc\s*\{[^}]*animation:\s*running-spin/s)
    expect(runningStatusCss).toContain('@keyframes running-breathe')
    expect(runningStatusCss).toMatch(/\.halo\s*\{[^}]*animation:\s*running-breathe/s)
    expect(runningStatusCss).toContain('@keyframes running-core')
    expect(runningStatusCss).toMatch(/\.core\s*\{[^}]*animation:\s*running-core/s)
    // 固定行高避免状态行上下起伏。
    expect(runningStatusCss).toMatch(/\.root\s*\{[^}]*height:\s*var\(--icon-btn\)/s)
    // 后台运行快照更新时也在绘制前贴底，避免「正在处理」被内容推着上下跳。
    expect(chatStreamTs).toContain('useLayoutEffect')
    expect(chatStreamTs).toContain('[live, messages, streaming]')

    expect(runningStatusCss).toContain('@keyframes running-shimmer')
    expect(runningStatusCss).toMatch(/\.label::after\s*\{[^}]*background-clip:\s*text/s)
    expect(runningStatusCss).toMatch(/\.label::after\s*\{[^}]*animation:\s*running-shimmer/s)
    // 秒数变化不能改变文字宽度，否则渐变会随元素尺寸重新缩放并出现闪缩。
    expect(runningStatusCss).toMatch(/\.label\s*\{[^}]*min-width:\s*10em/s)
    expect(runningStatusCss).toMatch(/\.label\s*\{[^}]*font-variant-numeric:\s*tabular-nums/s)

    // CSS Modules 会把 animation-name 改写成局部名，组件必须自带同名 keyframes。
    expect(spinnerCss).toContain('@keyframes spin')
    expect(processCss).toContain('@keyframes spin')
    expect(trajectoryToolbarCss).toContain('@keyframes spin')
  })

  it('所有 CSS Modules 动画名都能命中同文件的 keyframes', () => {
    const offenders: string[] = []
    for (const path of collectModuleCss(SRC)) {
      const css = readFileSync(path, 'utf8')
      const names = [...css.matchAll(/animation(?:-name)?:\s*([a-zA-Z][\w-]*)/g)]
        .map((match) => match[1] ?? '')
        .filter((name) => name !== '' && name !== 'none')
      for (const name of new Set(names)) {
        if (!new RegExp(`@keyframes\\s+${name}\\b`).test(css)) {
          offenders.push(`${path}: ${name}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('会话节点 marks 默认点状、Dock 式悬停放大并展示标题摘要预览', () => {
    expect(marksTsx).toContain('wgt-ConversationMarks')
    expect(marksTsx).toContain('data-testid="conversation-mark"')
    expect(marksTsx).toContain('data-testid="conversation-mark-preview"')
    expect(marksTsx).toContain('role="tooltip"')
    expect(marksTsx).toContain('data-turn-key')
    expect(marksCss).toMatch(/\.dot\s*\{[^}]*border-radius:\s*var\(--r-full\)/s)
    expect(marksCss).toMatch(/\.mark:hover \.dot[^{]*\{[^}]*transform:\s*scale\(1\.6\)/s)
    expect(marksCss).toContain('.mark:has(+ .mark:hover) .dot')
    expect(marksCss).toMatch(/\.preview\s*\{[^}]*background:\s*var\(--c-popover\)/s)
    expect(marksCss).toMatch(/\.previewTitle\s*\{[^}]*font-weight:\s*600/s)
    expect(marksCss).toContain('@container (max-width: 860px)')
    expect(messageThreadTsx).toContain('data-turn-key={turn.key}')
    expect(sessionsTsx).toContain('ConversationMarks')
    expect(sessionsTsx).toContain('buildConversationMarks')
  })

  it('页面与主要组件渲染带 wgt- / compt- 组件名类', () => {
    expect(sessionsTsx).toContain('compt-Sessions')
    expect(readFileSync(join(SRC, 'pages/login/login.tsx'), 'utf8')).toContain('compt-Login')
    expect(readFileSync(join(SRC, 'pages/assets/assets.tsx'), 'utf8')).toContain('compt-Assets')
    for (const [file, marker] of [
      ['SessionRow.tsx', 'wgt-SessionRow'],
      ['ProjectGroup.tsx', 'wgt-ProjectGroup'],
      ['SessionHeader.tsx', 'wgt-SessionHeader'],
      ['MessageThread.tsx', 'wgt-MessageThread'],
      ['RunningStatus.tsx', 'wgt-RunningStatus'],
      ['Composer.tsx', 'wgt-Composer'],
    ] as const) {
      expect(readFileSync(join(COMPONENTS, file), 'utf8')).toContain(marker)
    }
    expect(readFileSync(join(SRC, 'widgets/ui/button.tsx'), 'utf8')).toContain('wgt-Button')
  })

  it('会话主区不再残留 Tailwind 工具类', () => {
    expect(sessionsTsx).not.toMatch(/className="[^"]*\b(mt|mb|flex|gap|items|justify)-/)
  })
})
