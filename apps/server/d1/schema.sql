CREATE TABLE IF NOT EXISTS `agents` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `agents_owner_name_uq` ON `agents` (`owner_id`,`name`);;
CREATE TABLE IF NOT EXISTS `ai_providers` (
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
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `ai_providers_owner_idx` ON `ai_providers` (`owner_id`,`kind`);;
CREATE INDEX IF NOT EXISTS `ai_providers_owner_default_idx` ON `ai_providers` (`owner_id`,`is_default`);;
CREATE TABLE IF NOT EXISTS `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`target_kind` text,
	`target_id` text,
	`metadata` text,
	`ip` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE INDEX IF NOT EXISTS `audit_logs_action_idx` ON `audit_logs` (`action`,`created_at`);;
CREATE TABLE IF NOT EXISTS `hola_automation_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`automation_id` text NOT NULL,
	`status` text DEFAULT 'success' NOT NULL,
	`message` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`automation_id`) REFERENCES `hola_automations`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hola_automation_runs_automation_idx` ON `hola_automation_runs` (`automation_id`,`created_at`);;
CREATE TABLE IF NOT EXISTS `hola_automations` (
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
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hola_automations_owner_idx` ON `hola_automations` (`owner_id`,`updated_at`);;
CREATE TABLE IF NOT EXISTS `hola_session_agents` (
	`session_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`session_id`, `agent_id`),
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `hola_session_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`kind` text DEFAULT 'file' NOT NULL,
	`size` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hola_session_attachments_session_idx` ON `hola_session_attachments` (`session_id`);;
CREATE TABLE IF NOT EXISTS `hola_session_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` text NOT NULL,
	`seq` integer NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_session_events_seq_uq` ON `hola_session_events` (`session_id`,`seq`);;
CREATE TABLE IF NOT EXISTS `hola_session_files` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size` integer NOT NULL,
	`content` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hola_session_files_session_idx` ON `hola_session_files` (`session_id`);;
CREATE TABLE IF NOT EXISTS `hola_sessions` (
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
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `openbot_projects`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE INDEX IF NOT EXISTS `hola_sessions_owner_idx` ON `hola_sessions` (`owner_id`,`updated_at`);;
CREATE INDEX IF NOT EXISTS `hola_sessions_project_idx` ON `hola_sessions` (`project_id`);;
CREATE INDEX IF NOT EXISTS `hola_sessions_owner_deleted_idx` ON `hola_sessions` (`owner_id`,`deleted_at`);;
CREATE TABLE IF NOT EXISTS `manager_roles` (
	`manager_id` text NOT NULL,
	`role_code` text NOT NULL,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`manager_id`, `role_code`),
	FOREIGN KEY (`manager_id`) REFERENCES `managers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_code`) REFERENCES `roles`(`code`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `managers` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`last_login_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE UNIQUE INDEX IF NOT EXISTS `managers_email_uq` ON `managers` (`email`);;
CREATE TABLE IF NOT EXISTS `mcp_servers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`transport` text NOT NULL,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `mcp_servers_owner_name_uq` ON `mcp_servers` (`owner_id`,`name`);;
CREATE TABLE IF NOT EXISTS `openbot_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `openbot_projects_owner_path_uq` ON `openbot_projects` (`owner_id`,`path`);;
CREATE INDEX IF NOT EXISTS `openbot_projects_owner_idx` ON `openbot_projects` (`owner_id`,`updated_at`);;
CREATE TABLE IF NOT EXISTS `openbot_resources` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text,
	`name` text NOT NULL,
	`kind` text DEFAULT 'file' NOT NULL,
	`location` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `openbot_projects`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE INDEX IF NOT EXISTS `openbot_resources_owner_idx` ON `openbot_resources` (`owner_id`,`kind`);;
CREATE INDEX IF NOT EXISTS `openbot_resources_project_idx` ON `openbot_resources` (`project_id`);;
CREATE TABLE IF NOT EXISTS `openbot_tasks` (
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
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `openbot_projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`assignee_agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE INDEX IF NOT EXISTS `openbot_tasks_owner_idx` ON `openbot_tasks` (`owner_id`,`status`);;
CREATE INDEX IF NOT EXISTS `openbot_tasks_project_idx` ON `openbot_tasks` (`project_id`);;
CREATE TABLE IF NOT EXISTS `operators` (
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
);;
CREATE UNIQUE INDEX IF NOT EXISTS `operators_code_uq` ON `operators` (`code`);;
CREATE INDEX IF NOT EXISTS `operators_status_idx` ON `operators` (`status`);;
CREATE TABLE IF NOT EXISTS `permissions` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE TABLE IF NOT EXISTS `provider_models` (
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
	FOREIGN KEY (`provider_id`) REFERENCES `ai_providers`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `provider_models_provider_model_uq` ON `provider_models` (`provider_id`,`model`);;
CREATE INDEX IF NOT EXISTS `provider_models_provider_idx` ON `provider_models` (`provider_id`,`position`);;
CREATE TABLE IF NOT EXISTS `refresh_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`subject_kind` text NOT NULL,
	`subject_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`user_agent` text,
	`ip` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE UNIQUE INDEX IF NOT EXISTS `refresh_tokens_hash_uq` ON `refresh_tokens` (`token_hash`);;
CREATE INDEX IF NOT EXISTS `refresh_tokens_subject_idx` ON `refresh_tokens` (`subject_kind`,`subject_id`);;
CREATE TABLE IF NOT EXISTS `role_permissions` (
	`role_code` text NOT NULL,
	`permission_code` text NOT NULL,
	PRIMARY KEY(`role_code`, `permission_code`),
	FOREIGN KEY (`role_code`) REFERENCES `roles`(`code`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_code`) REFERENCES `permissions`(`code`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `roles` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`scope` text DEFAULT 'both' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE TABLE IF NOT EXISTS `skills` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`source` text DEFAULT 'local' NOT NULL,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `skills_owner_name_uq` ON `skills` (`owner_id`,`name`);;
CREATE TABLE IF NOT EXISTS `user_roles` (
	`user_id` text NOT NULL,
	`role_code` text NOT NULL,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`user_id`, `role_code`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_code`) REFERENCES `roles`(`code`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `users` (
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
	FOREIGN KEY (`operator_id`) REFERENCES `operators`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE UNIQUE INDEX IF NOT EXISTS `users_email_uq` ON `users` (`email`);;
CREATE INDEX IF NOT EXISTS `users_operator_idx` ON `users` (`operator_id`);;
CREATE TRIGGER IF NOT EXISTS trg_agents_updated_at AFTER UPDATE ON `agents` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `agents` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_ai_providers_updated_at AFTER UPDATE ON `ai_providers` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `ai_providers` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_automations_updated_at AFTER UPDATE ON `hola_automations` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_automations` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_sessions_updated_at AFTER UPDATE ON `hola_sessions` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_sessions` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_managers_updated_at AFTER UPDATE ON `managers` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `managers` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_mcp_servers_updated_at AFTER UPDATE ON `mcp_servers` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `mcp_servers` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_openbot_projects_updated_at AFTER UPDATE ON `openbot_projects` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `openbot_projects` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_openbot_resources_updated_at AFTER UPDATE ON `openbot_resources` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `openbot_resources` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_openbot_tasks_updated_at AFTER UPDATE ON `openbot_tasks` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `openbot_tasks` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_operators_updated_at AFTER UPDATE ON `operators` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `operators` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_provider_models_updated_at AFTER UPDATE ON `provider_models` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `provider_models` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_skills_updated_at AFTER UPDATE ON `skills` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `skills` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_users_updated_at AFTER UPDATE ON `users` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `users` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
