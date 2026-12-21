/**
 * @name 0007_pretty_penance.sql
 * @description Server drizzle/0007_pretty_penance.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `hola_sessions` ADD `reasoning_effort` varchar(16);--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `context_window` int unsigned;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `max_output` int unsigned;--> statement-breakpoint
ALTER TABLE `provider_models` ADD `enabled` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `provider_models` ADD `modalities` json;