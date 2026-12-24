/**
 * @name App.tsx
 * @description 官网根组件：组装导航、产品介绍区块与页脚。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Home } from '@pages/home/home'

export function App(): ReactElement {
  return <Home />
}
