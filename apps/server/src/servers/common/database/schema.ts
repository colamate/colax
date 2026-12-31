/**
 * @name schema.ts
 * @description 按 STORAGE_DRIVER 选择 MySQL 或 SQLite 数据表定义；对外保持相同表名与类型。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { env } from '@common/libs/env.js'
import * as mysql from '@common/database/schema.mysql.js'
import * as sqlite from '@common/database/schema.sqlite.js'

const useSqlite = env.STORAGE_DRIVER === 'sqlite' || env.STORAGE_DRIVER === 'd1'
type MysqlSchema = typeof mysql

function pick<K extends keyof MysqlSchema>(key: K): MysqlSchema[K] {
  return (useSqlite ? sqlite[key] : mysql[key]) as unknown as MysqlSchema[K]
}

export const operators = pick('operators')
export const users = pick('users')
export const managers = pick('managers')
export const roles = pick('roles')
export const permissions = pick('permissions')
export const rolePermissions = pick('rolePermissions')
export const userRoles = pick('userRoles')
export const managerRoles = pick('managerRoles')
export const refreshTokens = pick('refreshTokens')
export const emailVerifications = pick('emailVerifications')
export const oauthIdentities = pick('oauthIdentities')
export const oauthTickets = pick('oauthTickets')
export const auditLogs = pick('auditLogs')
export const openbotProjects = pick('openbotProjects')
export const holaWorkspaces = pick('holaWorkspaces')
export const holaSessions = pick('holaSessions')
export const holaSessionEvents = pick('holaSessionEvents')
export const aiProviders = pick('aiProviders')
export const providerModels = pick('providerModels')
export const skills = pick('skills')
export const mcpServers = pick('mcpServers')
export const agents = pick('agents')
export const openbotTasks = pick('openbotTasks')
export const openbotResources = pick('openbotResources')
export const holaSessionAgents = pick('holaSessionAgents')
export const holaAutomations = pick('holaAutomations')
export const holaAutomationRuns = pick('holaAutomationRuns')
export const holaTemplates = pick('holaTemplates')
export const hubAssets = pick('hubAssets')
export const hubAssetVersions = pick('hubAssetVersions')
export const hubAssetReviews = pick('hubAssetReviews')
export const hubInstallations = pick('hubInstallations')
export const hubRequirements = pick('hubRequirements')
export const hubRequirementVotes = pick('hubRequirementVotes')
export const hubRequirementComments = pick('hubRequirementComments')
export const holaSessionFiles = pick('holaSessionFiles')
export const holaSessionAttachments = pick('holaSessionAttachments')
export const usersRelations = pick('usersRelations')
export const userRolesRelations = pick('userRolesRelations')
export const managersRelations = pick('managersRelations')
export const managerRolesRelations = pick('managerRolesRelations')
export const rolesRelations = pick('rolesRelations')
export const rolePermissionsRelations = pick('rolePermissionsRelations')
