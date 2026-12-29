/**
 * @name HeroWorkbench.tsx
 * @description 首屏工作台示意：循环演示引用文件、检索、终端、计划与交付五个阶段。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, LoaderCircle } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { usePrefersReducedMotion } from '@common/lib/use-prefers-reduced-motion'
import styles from '@pages/home/components/hero-workbench.module.css'

const STEPS = [
  { tool: '@ 引用', detail: 'session.service.ts' },
  { tool: 'workspace.search', detail: '定位会话拆分的调用点' },
  { tool: 'terminal', detail: 'pnpm --filter @colax/server test' },
  { tool: 'Plan', detail: '确认拆分边界后再修改' },
] as const

const DELIVERABLES = [
  { path: 'session.routes.ts', note: '路由保持薄层' },
  { path: 'session.service.ts', note: '拆分职责' },
  { path: 'session.test.ts', note: '补充回归' },
] as const

/**
 * 首屏 Hola 工作台示意：按时间顺序点亮每一步，末尾展示交付文件。
 * 减少动效模式下直接展示完成态，不运行计时器。
 */
export function HeroWorkbench(): ReactElement {
  const reduced = usePrefersReducedMotion()
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (reduced) {
      setStep(STEPS.length)
      return
    }
    setStep(0)
    const timer = window.setInterval(() => {
      setStep((current) => (current >= STEPS.length ? 0 : current + 1))
    }, 1500)
    return () => window.clearInterval(timer)
  }, [reduced])

  const delivered = step >= STEPS.length

  return (
    <div
      className={styles.frame}
      data-testid="hero-workbench"
      data-step={step}
      role="img"
      aria-label="Hola 工作台演示：引用文件、检索代码、运行测试、确认计划并交付三个文件的变更"
    >
      <div className={styles.windowBar}>
        <span className={styles.brand}>
          <span className={styles.brandMark} aria-hidden>
            H
          </span>
          <span className={styles.brandName}>Hola</span>
        </span>
        <span className={styles.windowTitle}>拆分会话服务</span>
        <span className={styles.storage}>
          <span className={styles.storageDot} aria-hidden />
          本地 SQLite
        </span>
      </div>

      <div className={styles.body}>
        <aside className={styles.sidebar} aria-hidden>
          <span className={styles.newChat}>＋ 新会话</span>
          <span className={styles.sideLabel}>会话</span>
          <span className={styles.sideItem} data-active="true">
            拆分会话服务
          </span>
          <span className={styles.sideItem}>登录超时排查</span>
          <span className={styles.sideItem}>整理接口文档</span>
          <span className={styles.sideLabel}>项目</span>
          <span className={styles.sideProject}>colax / server</span>
          <span className={styles.sideHint}>@ 引用 · / 技能</span>
        </aside>

        <div className={styles.chat} aria-hidden>
          <div className={styles.userBubble}>
            帮我把 session.service.ts 拆小，保持现有接口不变。
          </div>

          <div className={styles.assistant}>
            <div className={styles.assistantHead}>
              <span className={styles.assistantMark}>H</span>
              <span>Hola</span>
              <span className={styles.modelChip}>模型 · 推理等级</span>
            </div>

            <ol className={styles.steps}>
              {STEPS.map((item, index) => {
                const state = index < step ? 'done' : index === step ? 'active' : 'pending'
                return (
                  <li key={item.tool} className={styles.step} data-state={state}>
                    <span className={styles.stepIcon}>
                      {state === 'done' ? (
                        <Check className={styles.icon} />
                      ) : state === 'active' ? (
                        <LoaderCircle className={`${styles.icon} ${styles.spin}`} />
                      ) : (
                        <span className={styles.stepIndex}>{index + 1}</span>
                      )}
                    </span>
                    <span className={styles.stepTool}>{item.tool}</span>
                    <span className={styles.stepDetail}>{item.detail}</span>
                  </li>
                )
              })}
            </ol>

            <div className={styles.deliverable} data-visible={delivered ? 'true' : 'false'}>
              <div className={styles.deliverableHead}>
                <span>变更文件</span>
                <span className={styles.deliverableStatus}>
                  {delivered ? '等待审阅' : '本轮进行中'}
                </span>
              </div>
              {delivered ? (
                <ul className={styles.files}>
                  {DELIVERABLES.map((file) => (
                    <li key={file.path} className={styles.file}>
                      <span className={styles.filePath}>{file.path}</span>
                      <span className={styles.fileNote}>{file.note}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.deliverableEmpty}>过程结束后，交付文件会汇总在这里</p>
              )}
            </div>
          </div>

          <div className={styles.composer}>
            <span className={styles.composerHint}>@ 引用文件</span>
            <span className={styles.composerHint}>/ 调用技能</span>
            <span className={styles.send}>发送</span>
          </div>
        </div>
      </div>
    </div>
  )
}
