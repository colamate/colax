/**
 * @name main.tsx
 * @description 官网入口：挂载根组件并引入全局设计令牌与基础样式。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@common/styles/tokens.css'
import '@common/styles/base.css'
import { App } from './App'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element for Hola website')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
