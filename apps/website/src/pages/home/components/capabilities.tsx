/**
 * @name Capabilities.tsx
 * @description 核心能力区：非对称能力面板，用真实功能细节替代等大卡片堆叠。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  Clock,
  FileText,
  FolderTree,
  GitBranch,
  Globe,
  MessageSquare,
  Puzzle,
  Search,
  ShieldCheck,
  SquareTerminal,
  type LucideIcon,
} from 'lucide-react'
import type { ReactElement } from 'react'

import { CAPABILITIES, type CapabilityIcon } from '@common/config/site-content'
import styles from '@pages/home/components/capabilities.module.css'

const ICONS: Record<CapabilityIcon, LucideIcon> = {
  chat: MessageSquare,
  workspace: FolderTree,
  extensions: Puzzle,
  automation: Clock,
  session: GitBranch,
  safety: ShieldCheck,
}

const LAYOUT: Record<CapabilityIcon, string> = {
  workspace: styles.cardWorkspace ?? '',
  chat: styles.cardChat ?? '',
  extensions: styles.cardExtensions ?? '',
  automation: styles.cardAutomation ?? '',
  session: styles.cardSession ?? '',
  safety: styles.cardSafety ?? '',
}

function WorkspaceVisual(): ReactElement {
  return (
    <div className={styles.filePanel} aria-hidden>
      <div className={styles.fileRow} data-active="true">
        <FolderTree className={styles.fileIcon} />
        <span className={styles.mono}>ac7a…/workspace</span>
        <span className={styles.fileMeta}>当前会话目录</span>
      </div>
      <div className={styles.fileRow}>
        <FileText className={styles.fileIcon} />
        <span className={styles.mono}>AUTH_DESIGN.md</span>
        <span className={styles.fileMeta}>预览</span>
      </div>
      <div className={styles.fileRow}>
        <SquareTerminal className={styles.fileIcon} />
        <span className={styles.mono}>pnpm --filter @colax/server test</span>
        <span className={styles.fileMeta}>终端</span>
      </div>
      <div className={styles.fileRow}>
        <Globe className={styles.fileIcon} />
        <span className={styles.mono}>右侧栏 · 内嵌浏览器</span>
        <span className={styles.fileMeta}>查资料</span>
      </div>
    </div>
  )
}

function ChatVisual(): ReactElement {
  return (
    <div className={styles.modelPanel} aria-hidden>
      <div className={styles.modelRow}>
        <span className={styles.modelLabel}>供应商 / 模型</span>
        <span className={styles.modelValue}>按会话切换</span>
      </div>
      <div className={styles.modelRow}>
        <span className={styles.modelLabel}>推理等级</span>
        <span className={styles.modelValue}>轻量到深入</span>
      </div>
      <div className={styles.modelRow}>
        <span className={styles.modelLabel}>上下文 / 输出上限</span>
        <span className={styles.modelValue}>会话级保存</span>
      </div>
    </div>
  )
}

function ExtensionVisual(): ReactElement {
  return (
    <div className={styles.tokenRow} aria-hidden>
      <span className={styles.codeToken}>/ 技能</span>
      <span className={styles.codeToken}>@ 文件与目录</span>
      <span className={styles.codeToken}>MCP</span>
      <span className={styles.codeToken}>Agent</span>
    </div>
  )
}

function AutomationVisual(): ReactElement {
  return (
    <div className={styles.flowRow} aria-hidden>
      <span className={styles.flowChip}>Plan 审阅</span>
      <span className={styles.flowArrow}>→</span>
      <span className={styles.flowChip}>Goal 追踪</span>
      <span className={styles.flowArrow}>→</span>
      <span className={styles.flowChip}>自动化</span>
    </div>
  )
}

function SessionVisual(): ReactElement {
  return (
    <div className={styles.sessionChips} aria-hidden>
      {['分叉', '编辑重发', '置顶', '全文搜索', 'Markdown / JSON 导出'].map((item) => (
        <span key={item} className={styles.sessionChip}>
          {item}
        </span>
      ))}
    </div>
  )
}

function SafetyVisual(): ReactElement {
  return (
    <div className={styles.safetyPanel} aria-hidden>
      <div className={styles.permissionRow}>
        <span className={styles.permissionLabel}>权限预设</span>
        <div className={styles.permissionChips}>
          <span className={styles.permissionChip}>只读</span>
          <span className={styles.permissionChip} data-active="true">
            工作区可写
          </span>
          <span className={styles.permissionChip}>完全访问</span>
        </div>
      </div>
      <p className={styles.safetyNote}>
        写入前可弹窗审批，代理提问留在输入区，随时停止本轮；停下来的会话也可以接着继续。
      </p>
    </div>
  )
}

const VISUALS: Partial<Record<CapabilityIcon, () => ReactElement>> = {
  workspace: WorkspaceVisual,
  chat: ChatVisual,
  extensions: ExtensionVisual,
  automation: AutomationVisual,
  session: SessionVisual,
  safety: SafetyVisual,
}

export function Capabilities(): ReactElement {
  return (
    <section className={styles.section} id="capabilities" aria-labelledby="capabilities-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <p className={styles.kicker}>核心能力</p>
          <h2 className={styles.title} id="capabilities-title">
            从对话开始，在工作区里做完。
          </h2>
          <p className={styles.lead}>
            Hola 把模型、工作区、扩展与会话记录组织在同一处。少切几个窗口，也少丢几段上下文。
          </p>
        </div>

        <div className={styles.grid} data-testid="capability-grid">
          {CAPABILITIES.map((capability) => {
            const Icon = ICONS[capability.icon]
            const Visual = VISUALS[capability.icon]
            return (
              <article
                key={capability.title}
                className={`${styles.card} ${LAYOUT[capability.icon]}`}
                data-capability={capability.icon}
              >
                <div className={styles.cardHead}>
                  <span className={styles.iconWrap}>
                    <Icon className={styles.icon} aria-hidden />
                  </span>
                  <span className={styles.tag}>{capability.tag}</span>
                </div>
                <h3 className={styles.cardTitle}>{capability.title}</h3>
                <p className={styles.cardText}>{capability.description}</p>
                {Visual !== undefined && <Visual />}
              </article>
            )
          })}
        </div>

        <div className={styles.searchNote} aria-hidden>
          <Search className={styles.searchIcon} />
          <span>全文搜索覆盖会话标题与消息内容；文件搜索限定在会话工作区内。</span>
        </div>
      </div>
    </section>
  )
}
