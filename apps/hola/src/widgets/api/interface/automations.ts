/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

export interface AutomationRunItem {
  readonly id: string
  readonly status: 'success' | 'error'
  readonly message: string | null
  readonly createdAt: string
}

export interface AutomationItem {
  readonly id: string
  readonly title: string
  readonly prompt: string
  readonly intervalMinutes: number
  readonly enabled: boolean
  readonly lastRunAt: string | null
  readonly nextRunAt: string | null
  readonly updatedAt: string
  readonly runs: readonly AutomationRunItem[]
}

export interface AutomationDraft {
  readonly title: string
  readonly prompt: string
  readonly intervalMinutes: number
  readonly enabled?: boolean
}

export interface AutomationPatch {
  readonly title?: string
  readonly prompt?: string
  readonly intervalMinutes?: number
  readonly enabled?: boolean
}
