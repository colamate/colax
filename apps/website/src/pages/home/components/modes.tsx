/**
 * @name Modes.tsx
 * @description 桌面端双模式区：可切换的本地 SQLite / 云端 MySQL 数据流向图。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, Cloud, HardDrive, Laptop, ShieldCheck } from 'lucide-react'
import { useState, type ReactElement } from 'react'

import { STORAGE_MODES, STORAGE_MODE_NOTE } from '@common/config/site-content'
import styles from '@pages/home/components/modes.module.css'

const LOCAL_MODE = STORAGE_MODES.find((mode) => mode.id === 'local') ?? STORAGE_MODES[0]!
const CLOUD_MODE = STORAGE_MODES.find((mode) => mode.id === 'cloud') ?? STORAGE_MODES[1]!

export function Modes(): ReactElement {
  const [activeId, setActiveId] = useState<'local' | 'cloud'>('local')
  const active = activeId === 'local' ? LOCAL_MODE : CLOUD_MODE
  const isLocal = active.id === 'local'

  return (
    <section className={styles.section} id="modes" aria-labelledby="modes-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <p className={styles.kicker}>桌面端双存储</p>
          <h2 className={styles.title} id="modes-title">
            数据放云端，还是留在你的电脑里？
          </h2>
          <p className={styles.lead}>
            同一套界面，同一个云端账号。你可以把会话交给云端 MySQL，也可以只写进本机
            SQLite——选择权在你手里。
          </p>
        </div>

        <div className={styles.modeBlock} data-mode={active.id} data-testid="storage-modes">
          <div className={styles.modeSwitch} role="group" aria-label="选择桌面端存储模式">
            {STORAGE_MODES.map((mode) => {
              const Icon = mode.id === 'local' ? HardDrive : Cloud
              const selected = mode.id === active.id
              return (
                <button
                  key={mode.id}
                  type="button"
                  className={styles.modeButton}
                  data-active={selected ? 'true' : 'false'}
                  aria-pressed={selected}
                  onClick={() => setActiveId(mode.id)}
                >
                  <Icon className={styles.modeIcon} aria-hidden />
                  <span className={styles.modeButtonText}>
                    <span className={styles.modeEyebrow}>{mode.eyebrow}</span>
                    <span className={styles.modeName}>{mode.title}</span>
                  </span>
                  <span className={styles.modeCheck} aria-hidden>
                    {selected && <Check className={styles.checkIcon} />}
                  </span>
                </button>
              )
            })}
          </div>

          <div className={styles.panel}>
            <div key={active.id} className={styles.details} data-testid="storage-details">
              <span className={styles.detailLabel}>{active.eyebrow}</span>
              <h3 className={styles.detailTitle}>{active.title}</h3>
              <p className={styles.summary}>{active.summary}</p>
              <ul className={styles.list}>
                {active.points.map((point) => (
                  <li key={point} className={styles.item}>
                    <Check className={styles.itemIcon} aria-hidden />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.diagramWrap}>
              <svg
                className={styles.diagram}
                viewBox="0 0 480 240"
                role="img"
                aria-label={
                  isLocal
                    ? '本地版本数据流：账号走云端登录，会话写入本机 SQLite'
                    : '云版本数据流：账号与会话都连接云端，会话写入云端 MySQL'
                }
              >
                <path
                  className={`${styles.wire} ${styles.wireAuth}`}
                  d="M148 106 C 208 106, 236 48, 316 48"
                />
                <path className={styles.wireHit} d="M148 106 C 208 106, 236 48, 316 48" />
                <path
                  className={`${styles.wire} ${styles.wireData}`}
                  d="M148 134 C 208 134, 236 180, 316 180"
                />
                <path className={styles.wireHit} d="M148 134 C 208 134, 236 180, 316 180" />

                <g className={styles.node} data-active="true">
                  <rect x="16" y="88" width="132" height="64" rx="12" />
                  <text x="32" y="116" className={styles.nodeTitle}>
                    Hola 桌面端
                  </text>
                  <text x="32" y="136" className={styles.nodeSub}>
                    随应用启动本地运行时
                  </text>
                </g>

                <g className={styles.node} data-active="true">
                  <rect x="316" y="20" width="148" height="56" rx="12" />
                  <text x="332" y="44" className={styles.nodeTitle}>
                    云端账号
                  </text>
                  <text x="332" y="62" className={styles.nodeSub}>
                    注册 · 登录 · 刷新
                  </text>
                </g>

                <g className={styles.node} data-active="true" data-kind={active.id}>
                  <rect x="316" y="152" width="148" height="64" rx="12" />
                  <text x="332" y="180" className={styles.nodeTitle}>
                    {isLocal ? '本机 SQLite' : '云端 MySQL'}
                  </text>
                  <text x="332" y="198" className={styles.nodeSub}>
                    {isLocal ? '会话与附件留在本机' : '跨设备继续历史会话'}
                  </text>
                </g>
              </svg>

              <div className={styles.mobileFlow} aria-hidden>
                <div className={styles.mobileNode}>
                  <Laptop className={styles.mobileNodeIcon} />
                  <span className={styles.mobileNodeText}>
                    <strong>Hola 桌面端</strong>
                    <small>随应用启动本地运行时</small>
                  </span>
                </div>
                <span className={styles.mobileConnector} />
                <div className={styles.mobileTargets}>
                  <div className={styles.mobileNode}>
                    <Cloud className={styles.mobileNodeIcon} />
                    <span className={styles.mobileNodeText}>
                      <strong>云端账号</strong>
                      <small>注册 · 登录 · 刷新</small>
                    </span>
                  </div>
                  <div className={styles.mobileNode} data-active="true">
                    {isLocal ? (
                      <HardDrive className={styles.mobileNodeIcon} />
                    ) : (
                      <Cloud className={styles.mobileNodeIcon} />
                    )}
                    <span className={styles.mobileNodeText}>
                      <strong>{isLocal ? '本机 SQLite' : '云端 MySQL'}</strong>
                      <small>{isLocal ? '会话与附件留在本机' : '跨设备继续历史会话'}</small>
                    </span>
                  </div>
                </div>
              </div>

              <div className={styles.diagramLegend}>
                <span className={styles.legendItem}>
                  <span className={styles.legendDot} data-kind="auth" aria-hidden />
                  认证：始终走云端账号
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.legendDot} data-kind="data" aria-hidden />
                  会话数据：{isLocal ? '本机 SQLite' : '云端 MySQL'}
                </span>
                <span className={styles.legendSafe}>
                  <ShieldCheck className={styles.legendIcon} aria-hidden />
                  {isLocal ? '本机文件与日志不离开设备' : '登录后跨设备继续会话'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <p className={styles.note} data-testid="storage-mode-note">
          {STORAGE_MODE_NOTE}
        </p>
      </div>
    </section>
  )
}
