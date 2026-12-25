RENAME TABLE `operators` TO `core_operators`, `users` TO `core_users`, `managers` TO `admin_managers`, `roles` TO `core_roles`, `permissions` TO `core_permissions`, `role_permissions` TO `core_role_permissions`, `user_roles` TO `core_user_roles`, `manager_roles` TO `admin_manager_roles`, `refresh_tokens` TO `core_refresh_tokens`, `audit_logs` TO `core_audit_logs`, `openbot_projects` TO `hola_projects`, `openbot_tasks` TO `hola_tasks`, `openbot_resources` TO `hola_resources`, `ai_providers` TO `hola_ai_providers`, `provider_models` TO `hola_ai_provider_models`, `skills` TO `hola_skills`, `mcp_servers` TO `hola_mcp_servers`, `agents` TO `hola_agents`;
--> statement-breakpoint
ALTER TABLE `hola_agents` DROP FOREIGN KEY `agents_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_ai_providers` DROP FOREIGN KEY `ai_providers_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_automations` DROP FOREIGN KEY `hola_automations_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_session_agents` DROP FOREIGN KEY `hola_session_agents_agent_id_agents_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_sessions` DROP FOREIGN KEY `hola_sessions_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_sessions` DROP FOREIGN KEY `hola_sessions_project_id_openbot_projects_id_fk`;
--> statement-breakpoint
ALTER TABLE `admin_manager_roles` DROP FOREIGN KEY `manager_roles_manager_id_managers_id_fk`;
--> statement-breakpoint
ALTER TABLE `admin_manager_roles` DROP FOREIGN KEY `manager_roles_role_code_roles_code_fk`;
--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` DROP FOREIGN KEY `mcp_servers_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_projects` DROP FOREIGN KEY `openbot_projects_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_resources` DROP FOREIGN KEY `openbot_resources_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_resources` DROP FOREIGN KEY `openbot_resources_project_id_openbot_projects_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_tasks` DROP FOREIGN KEY `openbot_tasks_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_tasks` DROP FOREIGN KEY `openbot_tasks_project_id_openbot_projects_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_tasks` DROP FOREIGN KEY `openbot_tasks_assignee_agent_id_agents_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_ai_provider_models` DROP FOREIGN KEY `provider_models_provider_id_ai_providers_id_fk`;
--> statement-breakpoint
ALTER TABLE `core_role_permissions` DROP FOREIGN KEY `role_permissions_role_code_roles_code_fk`;
--> statement-breakpoint
ALTER TABLE `core_role_permissions` DROP FOREIGN KEY `role_permissions_permission_code_permissions_code_fk`;
--> statement-breakpoint
ALTER TABLE `hola_skills` DROP FOREIGN KEY `skills_owner_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `core_user_roles` DROP FOREIGN KEY `user_roles_user_id_users_id_fk`;
--> statement-breakpoint
ALTER TABLE `core_user_roles` DROP FOREIGN KEY `user_roles_role_code_roles_code_fk`;
--> statement-breakpoint
ALTER TABLE `core_users` DROP FOREIGN KEY `users_operator_id_operators_id_fk`;
--> statement-breakpoint
ALTER TABLE `hola_session_agents` RENAME INDEX `hola_session_agents_agent_id_agents_id_fk` TO `hola_session_agents_agent_id_hola_agents_id_fk`;
--> statement-breakpoint
ALTER TABLE `admin_manager_roles` RENAME INDEX `manager_roles_role_code_roles_code_fk` TO `admin_manager_roles_role_code_core_roles_code_fk`;
--> statement-breakpoint
ALTER TABLE `hola_tasks` RENAME INDEX `openbot_tasks_assignee_agent_id_agents_id_fk` TO `hola_tasks_assignee_agent_id_hola_agents_id_fk`;
--> statement-breakpoint
ALTER TABLE `core_role_permissions` RENAME INDEX `role_permissions_permission_code_permissions_code_fk` TO `core_role_permissions_permission_code_core_permissions_code_fk`;
--> statement-breakpoint
ALTER TABLE `core_user_roles` RENAME INDEX `user_roles_role_code_roles_code_fk` TO `core_user_roles_role_code_core_roles_code_fk`;
--> statement-breakpoint
ALTER TABLE `hola_agents` RENAME INDEX `agents_owner_name_uq` TO `hola_agents_owner_name_uq`;
--> statement-breakpoint
ALTER TABLE `hola_ai_providers` RENAME INDEX `ai_providers_owner_idx` TO `hola_ai_providers_owner_idx`;
--> statement-breakpoint
ALTER TABLE `hola_ai_providers` RENAME INDEX `ai_providers_owner_default_idx` TO `hola_ai_providers_owner_default_idx`;
--> statement-breakpoint
ALTER TABLE `core_audit_logs` RENAME INDEX `audit_logs_action_idx` TO `core_audit_logs_action_idx`;
--> statement-breakpoint
ALTER TABLE `admin_managers` RENAME INDEX `managers_email_uq` TO `admin_managers_email_uq`;
--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` RENAME INDEX `mcp_servers_owner_name_uq` TO `hola_mcp_servers_owner_name_uq`;
--> statement-breakpoint
ALTER TABLE `hola_projects` RENAME INDEX `openbot_projects_owner_path_uq` TO `hola_projects_owner_path_uq`;
--> statement-breakpoint
ALTER TABLE `hola_projects` RENAME INDEX `openbot_projects_owner_idx` TO `hola_projects_owner_idx`;
--> statement-breakpoint
ALTER TABLE `hola_resources` RENAME INDEX `openbot_resources_owner_idx` TO `hola_resources_owner_idx`;
--> statement-breakpoint
ALTER TABLE `hola_resources` RENAME INDEX `openbot_resources_project_idx` TO `hola_resources_project_idx`;
--> statement-breakpoint
ALTER TABLE `hola_tasks` RENAME INDEX `openbot_tasks_owner_idx` TO `hola_tasks_owner_idx`;
--> statement-breakpoint
ALTER TABLE `hola_tasks` RENAME INDEX `openbot_tasks_project_idx` TO `hola_tasks_project_idx`;
--> statement-breakpoint
ALTER TABLE `core_operators` RENAME INDEX `operators_code_uq` TO `core_operators_code_uq`;
--> statement-breakpoint
ALTER TABLE `core_operators` RENAME INDEX `operators_status_idx` TO `core_operators_status_idx`;
--> statement-breakpoint
ALTER TABLE `hola_ai_provider_models` RENAME INDEX `provider_models_provider_model_uq` TO `hola_ai_provider_models_provider_model_uq`;
--> statement-breakpoint
ALTER TABLE `hola_ai_provider_models` RENAME INDEX `provider_models_provider_idx` TO `hola_ai_provider_models_provider_idx`;
--> statement-breakpoint
ALTER TABLE `core_refresh_tokens` RENAME INDEX `refresh_tokens_hash_uq` TO `core_refresh_tokens_hash_uq`;
--> statement-breakpoint
ALTER TABLE `core_refresh_tokens` RENAME INDEX `refresh_tokens_subject_idx` TO `core_refresh_tokens_subject_idx`;
--> statement-breakpoint
ALTER TABLE `hola_skills` RENAME INDEX `skills_owner_name_uq` TO `hola_skills_owner_name_uq`;
--> statement-breakpoint
ALTER TABLE `core_users` RENAME INDEX `users_email_uq` TO `core_users_email_uq`;
--> statement-breakpoint
ALTER TABLE `core_users` RENAME INDEX `users_operator_idx` TO `core_users_operator_idx`;
--> statement-breakpoint
ALTER TABLE `hola_agents` ADD CONSTRAINT `hola_agents_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_ai_providers` ADD CONSTRAINT `hola_ai_providers_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_automations` ADD CONSTRAINT `hola_automations_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_session_agents` ADD CONSTRAINT `hola_session_agents_agent_id_hola_agents_id_fk` FOREIGN KEY (`agent_id`) REFERENCES `hola_agents` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD CONSTRAINT `hola_sessions_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD CONSTRAINT `hola_sessions_project_id_hola_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `hola_projects` (`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `admin_manager_roles` ADD CONSTRAINT `admin_manager_roles_manager_id_admin_managers_id_fk` FOREIGN KEY (`manager_id`) REFERENCES `admin_managers` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `admin_manager_roles` ADD CONSTRAINT `admin_manager_roles_role_code_core_roles_code_fk` FOREIGN KEY (`role_code`) REFERENCES `core_roles` (`code`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD CONSTRAINT `hola_mcp_servers_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_projects` ADD CONSTRAINT `hola_projects_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_resources` ADD CONSTRAINT `hola_resources_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_resources` ADD CONSTRAINT `hola_resources_project_id_hola_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `hola_projects` (`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_tasks` ADD CONSTRAINT `hola_tasks_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_tasks` ADD CONSTRAINT `hola_tasks_project_id_hola_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `hola_projects` (`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_tasks` ADD CONSTRAINT `hola_tasks_assignee_agent_id_hola_agents_id_fk` FOREIGN KEY (`assignee_agent_id`) REFERENCES `hola_agents` (`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_ai_provider_models` ADD CONSTRAINT `hola_ai_provider_models_provider_id_hola_ai_providers_id_fk` FOREIGN KEY (`provider_id`) REFERENCES `hola_ai_providers` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `core_role_permissions` ADD CONSTRAINT `core_role_permissions_role_code_core_roles_code_fk` FOREIGN KEY (`role_code`) REFERENCES `core_roles` (`code`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `core_role_permissions` ADD CONSTRAINT `core_role_permissions_permission_code_core_permissions_code_fk` FOREIGN KEY (`permission_code`) REFERENCES `core_permissions` (`code`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `hola_skills` ADD CONSTRAINT `hola_skills_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `core_user_roles` ADD CONSTRAINT `core_user_roles_user_id_core_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `core_users` (`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `core_user_roles` ADD CONSTRAINT `core_user_roles_role_code_core_roles_code_fk` FOREIGN KEY (`role_code`) REFERENCES `core_roles` (`code`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `core_users` ADD CONSTRAINT `core_users_operator_id_core_operators_id_fk` FOREIGN KEY (`operator_id`) REFERENCES `core_operators` (`id`) ON DELETE set null ON UPDATE no action;
