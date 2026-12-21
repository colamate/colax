/**
 * @name chat.goal.test.ts
 * @description 自动化测试：Goal 命令解析
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  parseGoalCommand,
  withGoalContext,
} from '../../../../../src/servers/widgets/chat/chat.goal.js'

describe('Goal 命令解析', () => {
  it('空参数查看，支持中英文暂停/恢复/清除，其余文本设置目标', () => {
    expect(parseGoalCommand('')).toEqual({ action: 'show', text: '' })
    expect(parseGoalCommand('pause')).toEqual({ action: 'pause', text: '' })
    expect(parseGoalCommand('暂停')).toEqual({ action: 'pause', text: '' })
    expect(parseGoalCommand('resume')).toEqual({ action: 'resume', text: '' })
    expect(parseGoalCommand('继续')).toEqual({ action: 'resume', text: '' })
    expect(parseGoalCommand('clear')).toEqual({ action: 'clear', text: '' })
    expect(parseGoalCommand('完成发布')).toEqual({ action: 'set', text: '完成发布' })
  })

  it('只对 active 目标注入模型上下文', () => {
    expect(withGoalContext('你好', { goalText: '完成发布', goalStatus: 'active' })).toBe(
      '当前目标：完成发布\n\n你好',
    )
    expect(withGoalContext('你好', { goalText: '完成发布', goalStatus: 'paused' })).toBe('你好')
    expect(withGoalContext('你好', { goalText: null, goalStatus: null })).toBe('你好')
  })
})
