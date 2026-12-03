/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import './Brand.css'

/** Shared brand block used in both the sider and the login card. */
export function Brand(props: { color: string; className?: string }) {
  return (
    <div className={props.className === undefined ? 'brand' : `brand ${props.className}`}>
      <span className="brand-mark" style={{ background: props.color, color: '#fff' }}>
        C
      </span>
      <span>
        <strong>Colax</strong>
        <small>管理端 · Manager</small>
      </span>
    </div>
  )
}
