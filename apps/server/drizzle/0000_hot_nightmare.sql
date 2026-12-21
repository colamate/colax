/**
 * @name 0000_hot_nightmare.sql
 * @description Server drizzle/0000_hot_nightmare.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

CREATE TABLE `agents` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`description` varchar(255),
	`config` json,
	`enabled` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `agents_id` PRIMARY KEY(`id`),
	CONSTRAINT `agents_owner_name_uq` UNIQUE(`owner_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `ai_providers` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36),
	`kind` enum('openai','anthropic','deepseek','custom') NOT NULL,
	`label` varchar(128) NOT NULL,
	`base_url` varchar(512),
	`api_key_cipher` text,
	`enabled` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ai_providers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` varchar(36) NOT NULL,
	`actor_kind` enum('user','manager','system') NOT NULL,
	`actor_id` varchar(36),
	`action` varchar(128) NOT NULL,
	`target_kind` varchar(64),
	`target_id` varchar(64),
	`metadata` json,
	`ip` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hola_session_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`session_id` varchar(36) NOT NULL,
	`seq` int unsigned NOT NULL,
	`type` varchar(64) NOT NULL,
	`payload` json NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hola_session_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `hola_session_events_seq_uq` UNIQUE(`session_id`,`seq`)
);
--> statement-breakpoint
CREATE TABLE `hola_sessions` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`provider_kind` varchar(32),
	`model` varchar(128),
	`status` enum('active','archived') NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hola_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `manager_roles` (
	`manager_id` varchar(36) NOT NULL,
	`role_code` varchar(64) NOT NULL,
	`assigned_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `manager_roles_manager_id_role_code_pk` PRIMARY KEY(`manager_id`,`role_code`)
);
--> statement-breakpoint
CREATE TABLE `managers` (
	`id` varchar(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`display_name` varchar(64) NOT NULL,
	`status` enum('active','disabled') NOT NULL DEFAULT 'active',
	`last_login_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `managers_id` PRIMARY KEY(`id`),
	CONSTRAINT `managers_email_uq` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `mcp_servers` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`transport` enum('stdio','http','sse') NOT NULL,
	`config` json,
	`enabled` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `mcp_servers_id` PRIMARY KEY(`id`),
	CONSTRAINT `mcp_servers_owner_name_uq` UNIQUE(`owner_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`code` varchar(128) NOT NULL,
	`name` varchar(128) NOT NULL,
	`description` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `permissions_code` PRIMARY KEY(`code`)
);
--> statement-breakpoint
CREATE TABLE `refresh_tokens` (
	`id` varchar(36) NOT NULL,
	`subject_kind` enum('user','manager') NOT NULL,
	`subject_id` varchar(36) NOT NULL,
	`token_hash` char(64) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`revoked_at` timestamp,
	`user_agent` varchar(255),
	`ip` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `refresh_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `refresh_tokens_hash_uq` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_code` varchar(64) NOT NULL,
	`permission_code` varchar(128) NOT NULL,
	CONSTRAINT `role_permissions_role_code_permission_code_pk` PRIMARY KEY(`role_code`,`permission_code`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`code` varchar(64) NOT NULL,
	`name` varchar(128) NOT NULL,
	`description` varchar(255),
	`scope` enum('user','manager','both') NOT NULL DEFAULT 'both',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `roles_code` PRIMARY KEY(`code`)
);
--> statement-breakpoint
CREATE TABLE `skills` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`source` enum('builtin','local','registry') NOT NULL DEFAULT 'local',
	`config` json,
	`enabled` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `skills_id` PRIMARY KEY(`id`),
	CONSTRAINT `skills_owner_name_uq` UNIQUE(`owner_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`user_id` varchar(36) NOT NULL,
	`role_code` varchar(64) NOT NULL,
	`assigned_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_roles_user_id_role_code_pk` PRIMARY KEY(`user_id`,`role_code`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`display_name` varchar(64) NOT NULL,
	`avatar_url` varchar(512),
	`status` enum('active','disabled') NOT NULL DEFAULT 'active',
	`email_verified_at` timestamp,
	`last_login_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_uq` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `agents` ADD CONSTRAINT `agents_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD CONSTRAINT `ai_providers_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hola_session_events` ADD CONSTRAINT `hola_session_events_session_id_hola_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD CONSTRAINT `hola_sessions_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `manager_roles` ADD CONSTRAINT `manager_roles_manager_id_managers_id_fk` FOREIGN KEY (`manager_id`) REFERENCES `managers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `manager_roles` ADD CONSTRAINT `manager_roles_role_code_roles_code_fk` FOREIGN KEY (`role_code`) REFERENCES `roles`(`code`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mcp_servers` ADD CONSTRAINT `mcp_servers_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_code_roles_code_fk` FOREIGN KEY (`role_code`) REFERENCES `roles`(`code`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_code_permissions_code_fk` FOREIGN KEY (`permission_code`) REFERENCES `permissions`(`code`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skills` ADD CONSTRAINT `skills_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_code_roles_code_fk` FOREIGN KEY (`role_code`) REFERENCES `roles`(`code`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ai_providers_owner_idx` ON `ai_providers` (`owner_id`,`kind`);--> statement-breakpoint
CREATE INDEX `audit_logs_action_idx` ON `audit_logs` (`action`,`created_at`);--> statement-breakpoint
CREATE INDEX `hola_sessions_owner_idx` ON `hola_sessions` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_subject_idx` ON `refresh_tokens` (`subject_kind`,`subject_id`);