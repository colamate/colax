/**
 * @name command-popup.ts
 * @description 选择器条目点击后的动作：切换模型或把完整命令行交给聊天流域。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { CommandContribution } from '@/widgets/plugins'
import { PERMISSION_PRESETS } from '@common/config/permissions'
import type { ModelChoice } from '@pages/sessions/components/Composer'
import type { ModelSelection } from '@pages/sessions/interface/types'

export { PERMISSION_PRESETS }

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
