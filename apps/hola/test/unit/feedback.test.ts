/**
 * @name feedback.test.ts
 * @description 自动化测试：消息反馈分类
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { FEEDBACK_RATING_LABELS, feedbackCategories } from '@/pages/sessions/lib/feedback'

describe('消息反馈分类', () => {
  it('好评与差评分类独立且包含其他', () => {
    expect(feedbackCategories('like')).toContain('回答准确')
    expect(feedbackCategories('dislike')).toContain('回答错误')
    expect(feedbackCategories('like')).not.toEqual(feedbackCategories('dislike'))
    expect(FEEDBACK_RATING_LABELS).toEqual({ like: '好评', dislike: '差评' })
  })
})
