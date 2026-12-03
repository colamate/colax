/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { CSSProperties, ReactElement } from 'react'

export function Brand(props: { className?: string; color?: string }): ReactElement {
  const style: CSSProperties = { color: props.color ?? 'currentColor' }
  return (
    <span className={props.className} style={style}>
      <strong style={{ fontSize: 20, letterSpacing: '-0.02em' }}>Hola</strong>
    </span>
  )
}
