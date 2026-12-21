/**
 * @name service-icons.tsx
 * @description 服务商标识：能力服务（对话 / 图像 / 音频 / 视频 / 向量 / 推理 / 视觉）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 服务商标识：能力服务（对话 / 图像 / 音频 / 视频 / 向量 / 推理 / 视觉）。
 *
 * 与 `provider-icons` 的区别：供应商回答“模型从哪来”，
 * 服务标识回答“提供什么能力”。模型目录、能力徽标、空状态由此取图。
 */
export {
  Brain as ServiceReasoningIcon,
  Eye as ServiceVisionIcon,
  Image as ServiceImageIcon,
  MessageSquare as ServiceChatIcon,
  Mic as ServiceAudioIcon,
  Network as ServiceEmbeddingIcon,
  Video as ServiceVideoIcon,
} from 'lucide-react'
