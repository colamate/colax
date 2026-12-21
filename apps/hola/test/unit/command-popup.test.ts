/**
 * @name command-popup.test.ts
 * @description 自动化测试：commandPopupOptions
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { commandPopupOptions, PERMISSION_PRESETS } from '@/pages/sessions/lib/command-popup'
import { SLASH_COMMANDS } from '@/pages/sessions/plugins/commands'
import type { ModelChoice } from '@/pages/sessions/components/Composer'
import type { ModelSelection } from '@/pages/sessions/interface/types'

const choice: ModelChoice = {
  id: 'p1:m1',
  label: 'Mock · m1',
  kind: 'openai',
  model: 'm1',
  contextWindow: 128_000,
  maxOutput: 4096,
  reasoningEfforts: ['low', 'high'],
  reasoning: true,
  modalities: ['text'],
}

const selection: ModelSelection = {
  providerKind: 'openai',
  model: 'm1',
  reasoningEffort: 'high',
  contextWindow: 128_000,
  maxOutput: 4096,
}

describe('commandPopupOptions', () => {
  it('/model 生成模型选项并保留同模型推理档位', () => {
    const model = SLASH_COMMANDS.find((item) => item.name === 'model')
    expect(model).toBeDefined()
    const options = commandPopupOptions(model!, {
      modelChoices: [choice],
      modelSelection: selection,
    })
    expect(options).toHaveLength(1)
    expect(options[0]?.current).toBe(true)
    const action = options[0]?.action
    expect(action?.type).toBe('choose-model')
    if (action?.type === 'choose-model') {
      expect(action.selection).toEqual({
        providerKind: 'openai',
        model: 'm1',
        reasoningEffort: 'high',
        contextWindow: 128_000,
        maxOutput: 4096,
      })
    }
  })

  it('/permission 生成预设并派发 /permission <preset> 命令', () => {
    const permission = SLASH_COMMANDS.find((item) => item.name === 'permission')
    expect(permission).toBeDefined()
    const options = commandPopupOptions(permission!, {
      modelChoices: [],
      modelSelection: selection,
    })
    expect(options).toHaveLength(PERMISSION_PRESETS.length)
    expect(options[0]?.action).toEqual({
      type: 'run-command',
      line: '/permission read-only',
    })
  })

  it('无选择器的命令返回空选项', () => {
    const compact = SLASH_COMMANDS.find((item) => item.name === 'compact')
    expect(compact).toBeDefined()
    expect(commandPopupOptions(compact!, { modelChoices: [], modelSelection: selection })).toEqual(
      [],
    )
  })
})
