/**
 * @name admin.schemas.ts
 * @description Server servers/biz/manager/admin.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

import { EmailSchema, PasswordSchema } from '@biz/hola/auth/auth.schemas.js'

export const AccountStatusSchema = z.enum(['active', 'disabled'])
export const RoleScopeSchema = z.enum(['user', 'manager', 'both'])

export const RoleCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z][a-z0-9_]*$/, '角色标识只能包含小写字母、数字与下划线')

export const RoleListQuerySchema = z.object({ scope: RoleScopeSchema.optional() })

export const ListQuerySchema = z.object({
  query: z.string().trim().max(128).optional(),
  status: AccountStatusSchema.optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

export const AuditListQuerySchema = ListQuerySchema.extend({
  action: z.string().trim().max(128).optional(),
})

export const UserListQuerySchema = ListQuerySchema.extend({
  operatorId: z.string().min(1).max(64).optional(),
})

export const IdParamSchema = z.object({ id: z.string().min(1) })
export const RoleCodeParamSchema = z.object({ code: RoleCodeSchema })

export const UpdateStatusSchema = z.object({ status: AccountStatusSchema })

export const SetRolesSchema = z.object({
  roleCodes: z.array(z.string().min(1).max(64)).max(64),
})

export const SetUserOperatorSchema = z.object({
  operatorId: z.string().min(1).max(64).nullable(),
})

export const OperatorCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_-]*$/, '运营商编码只能包含小写字母、数字、短横线与下划线')

const OperatorFields = {
  name: z.string().trim().min(1).max(128),
  contactName: z.string().trim().max(64).nullable().optional(),
  contactEmail: z.union([z.email().max(254), z.literal(''), z.null()]).optional(),
  contactPhone: z.string().trim().max(32).nullable().optional(),
  description: z.string().trim().max(255).nullable().optional(),
  status: AccountStatusSchema.optional(),
}

export const CreateOperatorSchema = z.object({
  code: OperatorCodeSchema,
  ...OperatorFields,
})

export const UpdateOperatorSchema = z
  .object({
    code: OperatorCodeSchema.optional(),
    name: OperatorFields.name.optional(),
    contactName: OperatorFields.contactName,
    contactEmail: OperatorFields.contactEmail,
    contactPhone: OperatorFields.contactPhone,
    description: OperatorFields.description,
    status: OperatorFields.status,
  })
  .refine((value) => Object.keys(value).length > 0, { message: '至少提供一个待更新字段' })

export const HolaSessionListQuerySchema = z.object({
  query: z.string().trim().max(128).optional(),
  searchField: z.enum(['all', 'title', 'user', 'sessionId', 'model']).optional(),
  status: z.enum(['active', 'archived']).optional(),
  userId: z.string().min(1).max(64).optional(),
  operatorId: z.string().min(1).max(64).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

export const DashboardQuerySchema = z.object({
  granularity: z.enum(['today', 'day', 'week', 'month']).default('day'),
  operatorId: z.string().min(1).max(64).optional(),
})

export const CreateRoleSchema = z.object({
  code: RoleCodeSchema,
  name: z.string().trim().min(1).max(128),
  description: z.string().trim().max(255).optional(),
  scope: RoleScopeSchema,
  permissionCodes: z.array(z.string().min(1).max(128)).max(128).default([]),
})

export const UpdateRoleSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    description: z.string().trim().max(255).optional(),
    permissionCodes: z.array(z.string().min(1).max(128)).max(128).optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.description !== undefined ||
      value.permissionCodes !== undefined,
    { message: '至少提供一个待更新字段' },
  )

export const CreateManagerSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  displayName: z.string().trim().min(1).max(64),
  roleCodes: z.array(z.string().min(1).max(64)).max(64).default([]),
})
