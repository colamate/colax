/**
 * @name 0009_small_whizzer.sql
 * @description Server drizzle/0009_small_whizzer.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `hola_sessions` ADD `plan_mode` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `plan_document` text;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `plan_status` enum('pending','approved','rejected','dismissed');