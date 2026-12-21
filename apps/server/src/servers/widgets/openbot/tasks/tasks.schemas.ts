/**
 * @name tasks.schemas.ts
 * @description Server servers/widgets/openbot/tasks/tasks.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

export const TaskStatusSchema = z.enum(['todo', 'doing', 'done', 'blocked'])
export const TaskPrioritySchema = z.enum(['low', 'medium', 'high'])

const ProjectRef = z.string().uuid().nullable().optional()
const AgentRef = z.string().uuid().nullable().optional()

export const CreateTaskSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(4000).optional(),
  projectId: ProjectRef,
  assigneeAgentId: AgentRef,
  status: TaskStatusSchema.optional(),
  priority: TaskPrioritySchema.optional(),
  dueAt: z.coerce.date().nullable().optional(),
})

export const UpdateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    projectId: ProjectRef,
    assigneeAgentId: AgentRef,
    status: TaskStatusSchema.optional(),
    priority: TaskPrioritySchema.optional(),
    dueAt: z.coerce.date().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const ListTasksQuerySchema = z.object({
  status: TaskStatusSchema.optional(),
  projectId: z.string().uuid().optional(),
})
