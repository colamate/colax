/**
 * @name 0012_deep_tana_nile.sql
 * @description Server drizzle/0012_deep_tana_nile.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

CREATE TABLE `hola_automation_runs` (
	`id` varchar(36) NOT NULL,
	`automation_id` varchar(36) NOT NULL,
	`status` enum('success','error') NOT NULL DEFAULT 'success',
	`message` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hola_automation_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hola_automations` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`prompt` text NOT NULL,
	`interval_minutes` int unsigned NOT NULL,
	`enabled` boolean NOT NULL DEFAULT true,
	`last_run_at` timestamp,
	`next_run_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hola_automations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `hola_automation_runs` ADD CONSTRAINT `hola_automation_runs_automation_id_hola_automations_id_fk` FOREIGN KEY (`automation_id`) REFERENCES `hola_automations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hola_automations` ADD CONSTRAINT `hola_automations_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `hola_automation_runs_automation_idx` ON `hola_automation_runs` (`automation_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `hola_automations_owner_idx` ON `hola_automations` (`owner_id`,`updated_at`);