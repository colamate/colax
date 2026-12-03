/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'
import './common/assets/style/global.css'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('#root not found')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
