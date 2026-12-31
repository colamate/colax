CREATE TABLE IF NOT EXISTS `hola_agents` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_agents_owner_name_uq` ON `hola_agents` (`owner_id`,`name`);;
CREATE TABLE IF NOT EXISTS `hola_ai_providers` (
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
);;
CREATE INDEX IF NOT EXISTS `hola_ai_providers_owner_idx` ON `hola_ai_providers` (`owner_id`,`kind`);;
CREATE INDEX IF NOT EXISTS `hola_ai_providers_owner_default_idx` ON `hola_ai_providers` (`owner_id`,`is_default`);;
CREATE TABLE IF NOT EXISTS `core_audit_logs` (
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
CREATE INDEX IF NOT EXISTS `core_audit_logs_action_idx` ON `core_audit_logs` (`action`,`created_at`);;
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
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hola_automations_owner_idx` ON `hola_automations` (`owner_id`,`updated_at`);;
CREATE TABLE IF NOT EXISTS `hola_session_agents` (
	`session_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`session_id`, `agent_id`),
	FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_id`) REFERENCES `hola_agents`(`id`) ON UPDATE no action ON DELETE cascade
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
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `hola_projects`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE INDEX IF NOT EXISTS `hola_sessions_owner_idx` ON `hola_sessions` (`owner_id`,`updated_at`);;
CREATE INDEX IF NOT EXISTS `hola_sessions_project_idx` ON `hola_sessions` (`project_id`);;
CREATE INDEX IF NOT EXISTS `hola_sessions_owner_deleted_idx` ON `hola_sessions` (`owner_id`,`deleted_at`);;
CREATE TABLE IF NOT EXISTS `admin_manager_roles` (
	`manager_id` text NOT NULL,
	`role_code` text NOT NULL,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`manager_id`, `role_code`),
	FOREIGN KEY (`manager_id`) REFERENCES `admin_managers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_code`) REFERENCES `core_roles`(`code`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `admin_managers` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`last_login_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE UNIQUE INDEX IF NOT EXISTS `admin_managers_email_uq` ON `admin_managers` (`email`);;
CREATE TABLE IF NOT EXISTS `hola_workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`parent_path` text,
	`kind` text DEFAULT 'directory' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_workspaces_owner_path_uq` ON `hola_workspaces` (`owner_id`,`path`);;
CREATE INDEX IF NOT EXISTS `hola_workspaces_owner_parent_idx` ON `hola_workspaces` (`owner_id`,`parent_path`);;
CREATE TABLE IF NOT EXISTS `hola_mcp_servers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`transport` text NOT NULL,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`server_name` text,
	`description` text DEFAULT '' NOT NULL,
	`version` text DEFAULT '0.0.0' NOT NULL,
	`source_url` text,
	`checksum` text,
	`manifest` text,
	`secrets_cipher` text,
	`status` text DEFAULT 'probing' NOT NULL,
	`status_message` text,
	`tool_count` integer DEFAULT 0 NOT NULL,
	`tools_cache` text,
	`last_probe_at` integer,
	`runtime_capabilities` text,
	`installed_at` integer,
	`synced_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_mcp_servers_owner_name_uq` ON `hola_mcp_servers` (`owner_id`,`name`);;
CREATE INDEX IF NOT EXISTS `hola_mcp_servers_owner_server_idx` ON `hola_mcp_servers` (`owner_id`,`server_name`);;
CREATE TABLE IF NOT EXISTS `hola_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_projects_owner_path_uq` ON `hola_projects` (`owner_id`,`path`);;
CREATE INDEX IF NOT EXISTS `hola_projects_owner_idx` ON `hola_projects` (`owner_id`,`updated_at`);;
CREATE TABLE IF NOT EXISTS `hola_resources` (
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
);;
CREATE INDEX IF NOT EXISTS `hola_resources_owner_idx` ON `hola_resources` (`owner_id`,`kind`);;
CREATE INDEX IF NOT EXISTS `hola_resources_project_idx` ON `hola_resources` (`project_id`);;
CREATE TABLE IF NOT EXISTS `hola_tasks` (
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
);;
CREATE INDEX IF NOT EXISTS `hola_tasks_owner_idx` ON `hola_tasks` (`owner_id`,`status`);;
CREATE INDEX IF NOT EXISTS `hola_tasks_project_idx` ON `hola_tasks` (`project_id`);;
CREATE TABLE IF NOT EXISTS `core_operators` (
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
CREATE UNIQUE INDEX IF NOT EXISTS `core_operators_code_uq` ON `core_operators` (`code`);;
CREATE INDEX IF NOT EXISTS `core_operators_status_idx` ON `core_operators` (`status`);;
CREATE TABLE IF NOT EXISTS `core_permissions` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE TABLE IF NOT EXISTS `hola_ai_provider_models` (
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
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_ai_provider_models_provider_model_uq` ON `hola_ai_provider_models` (`provider_id`,`model`);;
CREATE INDEX IF NOT EXISTS `hola_ai_provider_models_provider_idx` ON `hola_ai_provider_models` (`provider_id`,`position`);;
CREATE TABLE IF NOT EXISTS `core_refresh_tokens` (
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
CREATE UNIQUE INDEX IF NOT EXISTS `core_refresh_tokens_hash_uq` ON `core_refresh_tokens` (`token_hash`);;
CREATE INDEX IF NOT EXISTS `core_refresh_tokens_subject_idx` ON `core_refresh_tokens` (`subject_kind`,`subject_id`);;
CREATE TABLE IF NOT EXISTS `core_role_permissions` (
	`role_code` text NOT NULL,
	`permission_code` text NOT NULL,
	PRIMARY KEY(`role_code`, `permission_code`),
	FOREIGN KEY (`role_code`) REFERENCES `core_roles`(`code`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_code`) REFERENCES `core_permissions`(`code`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `core_roles` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`scope` text DEFAULT 'both' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);;
CREATE TABLE IF NOT EXISTS `hola_skills` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`source` text DEFAULT 'local' NOT NULL,
	`config` text,
	`enabled` integer DEFAULT true NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`version` text DEFAULT '0.0.0' NOT NULL,
	`source_url` text,
	`checksum` text,
	`manifest` text,
	`status` text DEFAULT 'installed' NOT NULL,
	`status_message` text,
	`runtime_capabilities` text,
	`installed_at` integer,
	`synced_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_skills_owner_name_uq` ON `hola_skills` (`owner_id`,`name`);;
CREATE TABLE IF NOT EXISTS `core_user_roles` (
	`user_id` text NOT NULL,
	`role_code` text NOT NULL,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`user_id`, `role_code`),
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_code`) REFERENCES `core_roles`(`code`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `core_users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`avatar_url` text,
	`status` text DEFAULT 'active' NOT NULL,
	`operator_id` text,
	`email_verified_at` integer,
	`last_login_at` integer,
	`github_url` text,
	`country` text,
	`work_experience` text,
	`education` text,
	`bio` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`operator_id`) REFERENCES `core_operators`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE UNIQUE INDEX IF NOT EXISTS `core_users_email_uq` ON `core_users` (`email`);;
CREATE INDEX IF NOT EXISTS `core_users_operator_idx` ON `core_users` (`operator_id`);;
CREATE TRIGGER IF NOT EXISTS trg_hola_agents_updated_at AFTER UPDATE ON `hola_agents` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_agents` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_ai_providers_updated_at AFTER UPDATE ON `hola_ai_providers` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_ai_providers` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_automations_updated_at AFTER UPDATE ON `hola_automations` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_automations` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_sessions_updated_at AFTER UPDATE ON `hola_sessions` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_sessions` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_admin_managers_updated_at AFTER UPDATE ON `admin_managers` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `admin_managers` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_mcp_servers_updated_at AFTER UPDATE ON `hola_mcp_servers` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_mcp_servers` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_workspaces_updated_at AFTER UPDATE ON `hola_workspaces` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_workspaces` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_projects_updated_at AFTER UPDATE ON `hola_projects` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_projects` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_resources_updated_at AFTER UPDATE ON `hola_resources` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_resources` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_tasks_updated_at AFTER UPDATE ON `hola_tasks` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_tasks` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_core_operators_updated_at AFTER UPDATE ON `core_operators` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `core_operators` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_ai_provider_models_updated_at AFTER UPDATE ON `hola_ai_provider_models` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_ai_provider_models` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_skills_updated_at AFTER UPDATE ON `hola_skills` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_skills` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_core_users_updated_at AFTER UPDATE ON `core_users` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `core_users` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TABLE IF NOT EXISTS `core_email_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`user_id` text,
	`purpose` text NOT NULL,
	`code_hash` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`consumed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `core_email_verifications_email_idx` ON `core_email_verifications` (`email`);;
CREATE INDEX IF NOT EXISTS `core_email_verifications_user_idx` ON `core_email_verifications` (`user_id`);;
CREATE TABLE IF NOT EXISTS `core_oauth_identities` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`provider_user_id` text NOT NULL,
	`user_id` text NOT NULL,
	`email` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `core_oauth_identities_provider_user_uq` ON `core_oauth_identities` (`provider`,`provider_user_id`);;
CREATE UNIQUE INDEX IF NOT EXISTS `core_oauth_identities_provider_owner_uq` ON `core_oauth_identities` (`provider`,`user_id`);;
CREATE TABLE IF NOT EXISTS `core_oauth_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `core_oauth_tickets_hash_uq` ON `core_oauth_tickets` (`token_hash`);;
CREATE TABLE IF NOT EXISTS `hola_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`scene` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`manifest` text NOT NULL,
	`prompt` text NOT NULL,
	`variables` text NOT NULL,
	`recommended_model` text,
	`asset_refs` text NOT NULL,
	`permission_preset` text,
	`source` text DEFAULT 'builtin' NOT NULL,
	`hub_asset_id` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_templates_owner_scene_name_uq` ON `hola_templates` (`owner_id`,`scene`,`name`);;
CREATE INDEX IF NOT EXISTS `hola_templates_owner_scene_idx` ON `hola_templates` (`owner_id`,`scene`);;
CREATE TABLE IF NOT EXISTS `hub_asset_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version_id` text NOT NULL,
	`reviewer_id` text NOT NULL,
	`decision` text NOT NULL,
	`comment` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `hub_asset_versions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewer_id`) REFERENCES `admin_managers`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hub_asset_reviews_asset_idx` ON `hub_asset_reviews` (`asset_id`,`created_at`);;
CREATE TABLE IF NOT EXISTS `hub_asset_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version` text NOT NULL,
	`manifest` text NOT NULL,
	`checksum` text,
	`changelog` text,
	`published_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hub_asset_versions_asset_version_uq` ON `hub_asset_versions` (`asset_id`,`version`);;
CREATE TABLE IF NOT EXISTS `hub_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`display_name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`tags` text NOT NULL,
	`version` text DEFAULT '1.0.0' NOT NULL,
	`manifest` text NOT NULL,
	`source_url` text,
	`checksum` text,
	`capabilities` text NOT NULL,
	`surface` text DEFAULT 'both' NOT NULL,
	`verification_level` text DEFAULT 'experimental' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`review_note` text,
	`install_count` integer DEFAULT 0 NOT NULL,
	`published_at` integer,
	`author_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hub_assets_kind_name_uq` ON `hub_assets` (`kind`,`name`);;
CREATE INDEX IF NOT EXISTS `hub_assets_status_kind_idx` ON `hub_assets` (`status`,`kind`,`updated_at`);;
CREATE INDEX IF NOT EXISTS `hub_assets_author_idx` ON `hub_assets` (`author_id`);;
CREATE TABLE IF NOT EXISTS `hub_installations` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`target_kind` text NOT NULL,
	`target_id` text NOT NULL,
	`installed_version` text NOT NULL,
	`synced_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `hub_asset_versions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hub_installations_owner_asset_uq` ON `hub_installations` (`owner_id`,`asset_id`);;
CREATE INDEX IF NOT EXISTS `hub_installations_owner_idx` ON `hub_installations` (`owner_id`,`updated_at`);;
CREATE INDEX IF NOT EXISTS `hub_installations_asset_idx` ON `hub_installations` (`asset_id`);;
CREATE TABLE IF NOT EXISTS `hub_requirement_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`requirement_id` text NOT NULL,
	`author_id` text NOT NULL,
	`author_role` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hub_requirement_comments_req_idx` ON `hub_requirement_comments` (`requirement_id`,`created_at`);;
CREATE TABLE IF NOT EXISTS `hub_requirement_votes` (
	`requirement_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`requirement_id`, `user_id`),
	FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `hub_requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`module` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`priority` text DEFAULT 'p2' NOT NULL,
	`prd_ref` text,
	`submitter_id` text NOT NULL,
	`assignee_id` text,
	`vote_count` integer DEFAULT 0 NOT NULL,
	`closed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`submitter_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assignee_id`) REFERENCES `admin_managers`(`id`) ON UPDATE no action ON DELETE set null
);;
CREATE INDEX IF NOT EXISTS `hub_requirements_board_idx` ON `hub_requirements` (`platform`,`status`,`priority`);;
CREATE INDEX IF NOT EXISTS `hub_requirements_submitter_idx` ON `hub_requirements` (`submitter_id`);;
CREATE INDEX IF NOT EXISTS `hub_requirements_updated_idx` ON `hub_requirements` (`updated_at`);;
CREATE TRIGGER IF NOT EXISTS trg_hub_assets_updated_at AFTER UPDATE ON `hub_assets` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hub_assets` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hub_installations_updated_at AFTER UPDATE ON `hub_installations` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hub_installations` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hub_requirements_updated_at AFTER UPDATE ON `hub_requirements` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hub_requirements` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_templates_updated_at AFTER UPDATE ON `hola_templates` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_templates` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
