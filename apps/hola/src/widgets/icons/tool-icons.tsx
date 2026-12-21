/**
 * @name tool-icons.tsx
 * @description 工具类图标（补充分类）：AI 工具类别映射。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 工具类图标（补充分类）：AI 工具类别映射。
 *
 * 与对话轨迹的工具分类口径一致（读 / 写 / 改 / 命令 / 代码 /
 * 搜索 / 联网 / 子智能体 / 计划 / 提问），过程组、时间线、
 * 轨迹账本由此取图，不再散落在业务组件里直引。
 */
export {
  Brain as ToolReasoningIcon,
  Code2 as ToolCodeIcon,
  Cpu as ToolModelIcon,
  FileDiff as ToolEditIcon,
  FilePenLine as ToolWriteIcon,
  FileText as ToolReadIcon,
  FileText as ToolReadImageIcon,
  Globe as ToolWebIcon,
  HelpCircle as ToolQuestionsIcon,
  ListChecks as ToolPlanIcon,
  Search as ToolSearchIcon,
  Terminal as ToolCommandsIcon,
  Users as ToolSubagentsIcon,
  Wrench as ToolDefaultIcon,
} from 'lucide-react'
