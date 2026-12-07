/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** 合并条件类名并去重冲突的 Tailwind 工具类。 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
