/**
 * @name feedback.ts
 * @description 反馈分类选项：好评与差评各自独立。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type FeedbackRating = 'like' | 'dislike'

/** 反馈分类选项：好评与差评各自独立。 */
export const FEEDBACK_CATEGORIES: Record<FeedbackRating, readonly string[]> = {
  like: ['回答准确', '表达清晰', '响应迅速', '其他'],
  dislike: ['回答错误', '答非所问', '格式混乱', '内容不完整', '其他'],
}

export const FEEDBACK_RATING_LABELS: Record<FeedbackRating, string> = {
  like: '好评',
  dislike: '差评',
}

/** 返回某评分档位对应的分类列表。 */
export function feedbackCategories(rating: FeedbackRating): readonly string[] {
  return FEEDBACK_CATEGORIES[rating]
}
