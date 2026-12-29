/**
 * @name Download.tsx
 * @description 下载与开始区：下载桌面端 / 打开网页版入口、版本信息与仓库链接。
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
            <p className={styles.kicker}>下载与开始</p>
            <h2 className={styles.title} id="download-title">
              把 Hola 放到桌面上。
            </h2>
            <p className={styles.lead}>
              本地版本把会话留在本机
              SQLite；云版本和网页版让你跨设备继续同一份会话。两者使用同一个云端账号。
            </p>
            <div className={styles.metaRow}>
              <span className={styles.version}>当前版本 v{props.version}</span>
              <span className={styles.platforms}>macOS · Windows · Linux · Web</span>
            </div>
          </div>

          <div className={styles.options} data-testid="download-options">
            {DOWNLOAD_OPTIONS.map((option) => {
              const Icon = option.id === 'desktop' ? Laptop : Globe
              const ActionIcon = option.external ? ArrowUpRight : ArrowRight
              return (
                <article key={option.id} className={styles.option}>
                  <div className={styles.optionHead}>
                    <Icon className={styles.icon} aria-hidden />
                    <h3 className={styles.optionTitle}>{option.title}</h3>
                  </div>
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
