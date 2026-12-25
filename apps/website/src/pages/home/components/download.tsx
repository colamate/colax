/**
 * @name Download.tsx
 * @description 下载与开始区：桌面端与网页版入口、版本信息与模式说明。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowRight, ArrowUpRight, Globe, Laptop } from 'lucide-react'
import type { ReactElement } from 'react'

import { DOWNLOAD_OPTIONS, SITE } from '@common/config/site-content'
import styles from '@pages/home/components/download.module.css'

export function Download(props: { version: string }): ReactElement {
  return (
    <section className={styles.section} id="download" aria-labelledby="download-title">
      <div className={styles.inner}>
        <div className={styles.card}>
          <div className={styles.copy}>
            <span className={styles.eyebrow}>下载与开始</span>
            <h2 className={styles.title} id="download-title">
              在桌面端或浏览器里开始使用 Hola。
            </h2>
            <p className={styles.lead}>
              想在本机保存会话数据，选择桌面端本地版本；想在多设备继续同一份会话，使用云版本或网页版。
            </p>
            <div className={styles.version}>当前版本 v{props.version}</div>
          </div>

          <div className={styles.options} data-testid="download-options">
            {DOWNLOAD_OPTIONS.map((option) => {
              const Icon = option.id === 'desktop' ? Laptop : Globe
              const ActionIcon = option.external ? ArrowUpRight : ArrowRight
              return (
                <article key={option.id} className={styles.option}>
                  <span className={styles.iconWrap}>
                    <Icon className={styles.icon} aria-hidden />
                  </span>
                  <h3 className={styles.optionTitle}>{option.title}</h3>
                  <p className={styles.optionText}>{option.description}</p>
                  <a
                    className={styles.action}
                    href={option.href}
                    {...(option.external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
                  >
                    {option.action}
                    <ActionIcon className={styles.actionIcon} aria-hidden />
                  </a>
                </article>
              )
            })}
          </div>

          <div className={styles.sources} data-testid="download-sources">
            <span className={styles.sourceLabel}>GitHub 地址</span>
            <a
              className={styles.sourceLink}
              href={SITE.githubUrl}
              target="_blank"
              rel="noreferrer noopener"
              data-testid="download-github-link"
            >
              {SITE.githubUrl.replace(/^https:\/\//, '')}
              <ArrowUpRight className={styles.sourceIcon} aria-hidden />
            </a>
            <span className={styles.sourceLabel}>下载地址</span>
            <a
              className={styles.sourceLink}
              href={SITE.latestReleaseUrl}
              target="_blank"
              rel="noreferrer noopener"
              data-testid="download-release-link"
            >
              {SITE.latestReleaseUrl.replace(/^https:\/\//, '')}
              <ArrowUpRight className={styles.sourceIcon} aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
