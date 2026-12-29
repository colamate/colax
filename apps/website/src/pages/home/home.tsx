/**
 * @name home.tsx
 * @description 官网首页：按顺序组装导航、首屏、真实场景、能力、双存储、开始使用、下载、FAQ 与页脚。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import packageJson from '@root/package.json'
import { Capabilities } from '@pages/home/components/capabilities'
import { Download } from '@pages/home/components/download'
import { Faq } from '@pages/home/components/faq'
import { Footer } from '@pages/home/components/footer'
import { Header } from '@pages/home/components/header'
import { Hero } from '@pages/home/components/hero'
import { Modes } from '@pages/home/components/modes'
import { Scenarios } from '@pages/home/components/scenarios'
import { Workflow } from '@pages/home/components/workflow'
import styles from '@pages/home/home.module.css'

export function Home(): ReactElement {
  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#main">
        跳到主要内容
      </a>
      <Header />
      <main id="main">
        <Hero />
        <Scenarios />
        <Capabilities />
        <Modes />
        <Workflow />
        <Download version={packageJson.version} />
        <Faq />
      </main>
      <Footer version={packageJson.version} />
    </div>
  )
}
