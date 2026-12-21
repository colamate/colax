/**
 * @name 0010_magical_martin_li.sql
 * @description Server drizzle/0010_magical_martin_li.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `hola_sessions` ADD `goal_text` text;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `goal_status` enum('active','paused');