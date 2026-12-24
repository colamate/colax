/**
 * @name Hero.tsx
 * @description 官网首屏：产品定位、主行动按钮与 Hola 工作台界面示意。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowRight, CircleCheck, Sparkles } from 'lucide-react'
import type { ReactElement } from 'react'

import { HERO, HERO_POINTS } from '@common/config/site-content'
import styles from '@pages/home/components/hero.module.css'

export function Hero(): ReactElement {
  return (
    <section className={styles.hero} id="top" aria-labelledby="hero-title">
      <div className={styles.copy}>
        <div className={styles.eyebrow}>
          <Sparkles className={styles.eyebrowIcon} aria-hidden />
          {HERO.eyebrow}
        </div>
        <h1 className={styles.title} id="hero-title">
          {HERO.title}
        </h1>
        <p className={styles.lead}>{HERO.lead}</p>

        <div className={styles.actions}>
          <a className={styles.primary} href={HERO.primaryAction.href}>
            {HERO.primaryAction.label}
            <ArrowRight className={styles.buttonIcon} aria-hidden />
          </a>
          <a className={styles.secondary} href={HERO.secondaryAction.href}>
            {HERO.secondaryAction.label}
          </a>
        </div>

        <ul className={styles.points}>
          {HERO_POINTS.map((point) => (
            <li key={point} className={styles.point}>
              <CircleCheck className={styles.pointIcon} aria-hidden />
              {point}
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.visual} aria-hidden>
        <div className={styles.window}>
          <div className={styles.windowBar}>
            <span className={styles.dot} />
            <span className={styles.dot} />
            <span className={styles.dot} />
            <span className={styles.windowTitle}>Hola · 新会话</span>
          </div>
          <div className={styles.windowBody}>
            <div className={styles.sidebar}>
              <div className={styles.sideBrand}>Hola</div>
              <div className={styles.sideButton}>＋ 新会话</div>
              <div className={styles.sideGroup}>项目</div>
              <div className={styles.sideItem} data-active="true">
                工作区重构
              </div>
              <div className={styles.sideItem}>周报整理</div>
              <div className={styles.sideItem}>接口联调</div>
            </div>
            <div className={styles.chat}>
              <div className={styles.userBubble}>帮我梳理这个仓库的模块边界，并给出重构计划。</div>
              <div className={styles.assistant}>
                <div className={styles.assistantHead}>
                  <span className={styles.assistantMark}>H</span>
                  <span>Hola</span>
                  <span className={styles.modelChip}>模型 · 推理等级</span>
                </div>
                <div className={styles.assistantLine} />
                <div className={styles.assistantLine} data-short="true" />
                <div className={styles.toolCard}>
                  <span className={styles.toolName}>workspace.search</span>
                  <span className={styles.toolStatus}>已完成 · 12 个文件</span>
                </div>
                <div className={styles.assistantLine} data-short="true" />
              </div>
              <div className={styles.composer}>
                <span className={styles.composerText}>@ 引用文件 · / 调用命令与技能</span>
                <span className={styles.send}>发送</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
