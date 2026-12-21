/**
 * @name 0001_sudden_stone_men.sql
 * @description Server drizzle/0001_sudden_stone_men.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

CREATE TABLE `hola_session_agents` (
	`session_id` varchar(36) NOT NULL,
	`agent_id` varchar(36) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hola_session_agents_session_id_agent_id_pk` PRIMARY KEY(`session_id`,`agent_id`)
);
--> statement-breakpoint
CREATE TABLE `hola_session_attachments` (
	`id` varchar(36) NOT NULL,
	`session_id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`path` varchar(1024) NOT NULL,
	`kind` enum('file','image','link') NOT NULL DEFAULT 'file',
	`size` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hola_session_attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `openbot_projects` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`path` varchar(700) NOT NULL,
	`description` varchar(255),
	`status` enum('active','archived') NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `openbot_projects_id` PRIMARY KEY(`id`),
	CONSTRAINT `openbot_projects_owner_path_uq` UNIQUE(`owner_id`,`path`)
);
--> statement-breakpoint
CREATE TABLE `openbot_resources` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`project_id` varchar(36),
	`name` varchar(128) NOT NULL,
	`kind` enum('file','link','note') NOT NULL DEFAULT 'file',
	`location` varchar(1024) NOT NULL,
	`description` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `openbot_resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `openbot_tasks` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`project_id` varchar(36),
	`assignee_agent_id` varchar(36),
	`title` varchar(255) NOT NULL,
	`description` text,
	`status` enum('todo','doing','done','blocked') NOT NULL DEFAULT 'todo',
	`priority` enum('low','medium','high') NOT NULL DEFAULT 'medium',
	`due_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `openbot_tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `project_id` varchar(36);--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `workspace_dir` varchar(1024);--> statement-breakpoint
ALTER TABLE `hola_session_agents` ADD CONSTRAINT `hola_session_agents_session_id_hola_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hola_session_agents` ADD CONSTRAINT `hola_session_agents_agent_id_agents_id_fk` FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hola_session_attachments` ADD CONSTRAINT `hola_session_attachments_session_id_hola_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `openbot_projects` ADD CONSTRAINT `openbot_projects_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `openbot_resources` ADD CONSTRAINT `openbot_resources_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `openbot_resources` ADD CONSTRAINT `openbot_resources_project_id_openbot_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `openbot_projects`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `openbot_tasks` ADD CONSTRAINT `openbot_tasks_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `openbot_tasks` ADD CONSTRAINT `openbot_tasks_project_id_openbot_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `openbot_projects`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `openbot_tasks` ADD CONSTRAINT `openbot_tasks_assignee_agent_id_agents_id_fk` FOREIGN KEY (`assignee_agent_id`) REFERENCES `agents`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `hola_session_attachments_session_idx` ON `hola_session_attachments` (`session_id`);--> statement-breakpoint
CREATE INDEX `openbot_projects_owner_idx` ON `openbot_projects` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `openbot_resources_owner_idx` ON `openbot_resources` (`owner_id`,`kind`);--> statement-breakpoint
CREATE INDEX `openbot_resources_project_idx` ON `openbot_resources` (`project_id`);--> statement-breakpoint
CREATE INDEX `openbot_tasks_owner_idx` ON `openbot_tasks` (`owner_id`,`status`);--> statement-breakpoint
CREATE INDEX `openbot_tasks_project_idx` ON `openbot_tasks` (`project_id`);--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD CONSTRAINT `hola_sessions_project_id_openbot_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `openbot_projects`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `hola_sessions_project_idx` ON `hola_sessions` (`project_id`);