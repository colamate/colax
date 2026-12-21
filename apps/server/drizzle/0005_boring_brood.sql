/**
 * @name 0005_boring_brood.sql
 * @description Server drizzle/0005_boring_brood.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `ai_providers` ADD `vendor_id` varchar(64);--> statement-breakpoint
ALTER TABLE `provider_models` ADD `context_window` int unsigned;--> statement-breakpoint
ALTER TABLE `provider_models` ADD `max_output` int unsigned;