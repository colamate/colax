CREATE TABLE `hola_agents` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_agents_owner_name_uq` ON `hola_agents` (`owner_id`,`name`);--> statement-breakpoint
CREATE TABLE `hola_ai_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`base_url` text,
	`api_key_cipher` text,
	`model` text,
	`context_window` integer,
	`max_output` integer,
	`reasoning` integer DEFAULT false NOT NULL,
	`api_key_env` text,
	`vendor_id` text,
	`compat` text,
	`priority` integer DEFAULT 0 NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hola_ai_providers_owner_idx` ON `hola_ai_providers` (`owner_id`,`kind`);--> statement-breakpoint
CREATE INDEX `hola_ai_providers_owner_default_idx` ON `hola_ai_providers` (`owner_id`,`is_default`);--> statement-breakpoint
CREATE TABLE `core_audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`target_kind` text,
	`target_id` text,
	`metadata` text,
	`ip` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `core_audit_logs_action_idx` ON `core_audit_logs` (`action`,`created_at`);--> statement-breakpoint
CREATE TABLE `hola_automation_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`automation_id` text NOT NULL,
	`status` text DEFAULT 'success' NOT NULL,
	`message` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`automation_id`) REFERENCES `hola_automations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hola_automation_runs_automation_idx` ON `hola_automation_runs` (`automation_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `hola_automations` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`prompt` text NOT NULL,
	`interval_minutes` integer NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_run_at` integer,
	`next_run_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hola_automations_owner_idx` ON `hola_automations` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `hola_session_agents` (
	`session_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`session_id`, `agent_id`),
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_id`) REFERENCES `hola_agents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hola_session_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`kind` text DEFAULT 'file' NOT NULL,
	`size` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hola_session_attachments_session_idx` ON `hola_session_attachments` (`session_id`);--> statement-breakpoint
CREATE TABLE `hola_session_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` text NOT NULL,
	`seq` integer NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_session_events_seq_uq` ON `hola_session_events` (`session_id`,`seq`);--> statement-breakpoint
CREATE TABLE `hola_session_files` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size` integer NOT NULL,
	`content` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hola_session_files_session_idx` ON `hola_session_files` (`session_id`);--> statement-breakpoint
CREATE TABLE `hola_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`provider_kind` text,
	`model` text,
	`reasoning_effort` text,
	`context_window` integer,
	`max_output` integer,
	`project_id` text,
	`workspace_dir` text,
	`permission_preset` text,
	`plan_mode` integer DEFAULT false NOT NULL,
	`plan_document` text,
	`plan_status` text,
	`goal_text` text,
	`goal_status` text,
	`status` text DEFAULT 'active' NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `hola_projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `hola_sessions_owner_idx` ON `hola_sessions` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `hola_sessions_project_idx` ON `hola_sessions` (`project_id`);--> statement-breakpoint
CREATE INDEX `hola_sessions_owner_deleted_idx` ON `hola_sessions` (`owner_id`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `admin_manager_roles` (
	`manager_id` text NOT NULL,
	`role_code` text NOT NULL,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`manager_id`, `role_code`),
	FOREIGN KEY (`manager_id`) REFERENCES `admin_managers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_code`) REFERENCES `core_roles`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `admin_managers` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`last_login_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_managers_email_uq` ON `admin_managers` (`email`);--> statement-breakpoint
CREATE TABLE `hola_mcp_servers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`transport` text NOT NULL,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_mcp_servers_owner_name_uq` ON `hola_mcp_servers` (`owner_id`,`name`);--> statement-breakpoint
CREATE TABLE `hola_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_projects_owner_path_uq` ON `hola_projects` (`owner_id`,`path`);--> statement-breakpoint
CREATE INDEX `hola_projects_owner_idx` ON `hola_projects` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `hola_resources` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text,
	`name` text NOT NULL,
	`kind` text DEFAULT 'file' NOT NULL,
	`location` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `hola_projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `hola_resources_owner_idx` ON `hola_resources` (`owner_id`,`kind`);--> statement-breakpoint
CREATE INDEX `hola_resources_project_idx` ON `hola_resources` (`project_id`);--> statement-breakpoint
CREATE TABLE `hola_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text,
	`assignee_agent_id` text,
	`title` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'todo' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`due_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `hola_projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`assignee_agent_id`) REFERENCES `hola_agents`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `hola_tasks_owner_idx` ON `hola_tasks` (`owner_id`,`status`);--> statement-breakpoint
CREATE INDEX `hola_tasks_project_idx` ON `hola_tasks` (`project_id`);--> statement-breakpoint
CREATE TABLE `core_operators` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`contact_name` text,
	`contact_email` text,
	`contact_phone` text,
	`description` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `core_operators_code_uq` ON `core_operators` (`code`);--> statement-breakpoint
CREATE INDEX `core_operators_status_idx` ON `core_operators` (`status`);--> statement-breakpoint
CREATE TABLE `core_permissions` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hola_ai_provider_models` (
	`id` text PRIMARY KEY NOT NULL,
	`provider_id` text NOT NULL,
	`model` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`context_window` integer,
	`max_output` integer,
	`input_price` real,
	`output_price` real,
	`enabled` integer DEFAULT true NOT NULL,
	`modalities` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`provider_id`) REFERENCES `hola_ai_providers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_ai_provider_models_provider_model_uq` ON `hola_ai_provider_models` (`provider_id`,`model`);--> statement-breakpoint
CREATE INDEX `hola_ai_provider_models_provider_idx` ON `hola_ai_provider_models` (`provider_id`,`position`);--> statement-breakpoint
CREATE TABLE `core_refresh_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`subject_kind` text NOT NULL,
	`subject_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`user_agent` text,
	`ip` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `core_refresh_tokens_hash_uq` ON `core_refresh_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `core_refresh_tokens_subject_idx` ON `core_refresh_tokens` (`subject_kind`,`subject_id`);--> statement-breakpoint
CREATE TABLE `core_role_permissions` (
	`role_code` text NOT NULL,
	`permission_code` text NOT NULL,
	PRIMARY KEY(`role_code`, `permission_code`),
	FOREIGN KEY (`role_code`) REFERENCES `core_roles`(`code`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_code`) REFERENCES `core_permissions`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `core_roles` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`scope` text DEFAULT 'both' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hola_skills` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`source` text DEFAULT 'local' NOT NULL,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_skills_owner_name_uq` ON `hola_skills` (`owner_id`,`name`);--> statement-breakpoint
CREATE TABLE `core_user_roles` (
	`user_id` text NOT NULL,
	`role_code` text NOT NULL,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`user_id`, `role_code`),
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_code`) REFERENCES `core_roles`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `core_users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`avatar_url` text,
	`status` text DEFAULT 'active' NOT NULL,
	`operator_id` text,
	`email_verified_at` integer,
	`last_login_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`operator_id`) REFERENCES `core_operators`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `core_users_email_uq` ON `core_users` (`email`);--> statement-breakpoint
CREATE INDEX `core_users_operator_idx` ON `core_users` (`operator_id`);