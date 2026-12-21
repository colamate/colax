/**
 * @name 0004_nice_logan.sql
 * @description Server drizzle/0004_nice_logan.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `hola_session_events` MODIFY COLUMN `created_at` timestamp(3) NOT NULL DEFAULT (now());