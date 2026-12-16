/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/**
 * 状态类图标：加载、成功、失败与提示。
 *
 * `LoadingIcon` 配合统一 `<Icon spin>` 使用，会自动标记
 * `data-motion-essential`，在减少动态效果下仍保留旋转。
 */
export {
  CircleAlert as ErrorIcon,
  CircleCheck as SuccessIcon,
  HelpCircle as HelpIcon,
  Info as InfoIcon,
  Loader2 as LoadingIcon,
  Sparkles as SparklesIcon,
} from 'lucide-react'
