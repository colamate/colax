/**
 * @name 0011_unique_blur.sql
 * @description Server drizzle/0011_unique_blur.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

CREATE TABLE `hola_session_files` (
	`id` varchar(36) NOT NULL,
	`session_id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`mime_type` varchar(128) NOT NULL,
	`size` int unsigned NOT NULL,
	`content` longtext NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hola_session_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `hola_session_files` ADD CONSTRAINT `hola_session_files_session_id_hola_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `hola_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `hola_session_files_session_idx` ON `hola_session_files` (`session_id`);