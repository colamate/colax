/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { CommandContribution } from '@/widgets/plugins'
import type { ModelChoice } from '../components/Composer'
import type { ModelSelection } from '../interface/types'

/** 权限预设选择器条目；与 DSH `/permission <preset>` 参数保持一致。 */
export interface PermissionPresetOption {
  readonly id: 'read-only' | 'workspace-write' | 'full-access'
  readonly label: string
  readonly description: string
}

export const PERMISSION_PRESETS: readonly PermissionPresetOption[] = [
  {
    id: 'read-only',
    label: '只读',
    description: '只允许读取工作区与查询信息，不修改文件',
  },
  {
    id: 'workspace-write',
    label: '工作区可写',
    description: '允许修改当前工作区内的文件',
  },
  {
    id: 'full-access',
    label: '完全访问',
    description: '允许执行命令并访问工作区外的资源',
  },
]

/** 选择器条目点击后的动作：切换模型或把完整命令行交给聊天流域。 */
export type CommandPopupAction =
  | { readonly type: 'choose-model'; readonly selection: ModelSelection }
  | { readonly type: 'run-command'; readonly line: string }

/** 命令选择器的一条可执行选项。 */
export interface CommandPopupOption {
  readonly id: string
  readonly label: string
  readonly detail?: string
  readonly current: boolean
  readonly action: CommandPopupAction
}

/**
 * 为 popupSelect 命令生成选项；未知命令返回空列表。
 *
 * @param command 当前命令
 * @param context 模型选项与当前会话选择（用于标记当前项）
 */
export function commandPopupOptions(
  command: CommandContribution,
  context: { modelChoices: readonly ModelChoice[]; modelSelection: ModelSelection },
): CommandPopupOption[] {
  if (command.name === 'model') {
    return context.modelChoices.map((choice) => {
      const isCurrent =
        context.modelSelection.model === choice.model &&
        context.modelSelection.providerKind === choice.kind
      return {
        id: choice.id,
        label: choice.label,
        detail: choice.reasoningEfforts === null ? undefined : `推理 ${choice.reasoningEfforts.join('/')}`,
        current: isCurrent,
        action: {
          type: 'choose-model',
          selection: {
            providerKind: choice.kind,
            model: choice.model,
            reasoningEffort: isCurrent ? context.modelSelection.reasoningEffort : null,
            contextWindow: choice.contextWindow,
            maxOutput: choice.maxOutput,
          },
        },
      }
    })
  }
  if (command.name === 'permission') {
    return PERMISSION_PRESETS.map((preset) => ({
      id: preset.id,
      label: preset.label,
      detail: preset.description,
      current: false,
      action: { type: 'run-command', line: `/permission ${preset.id}` },
    }))
  }
  return []
}
