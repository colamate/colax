/**
 * @name 0008_complete_jimmy_woo.sql
 * @description Server drizzle/0008_complete_jimmy_woo.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `hola_sessions` ADD `permission_preset` enum('read-only','workspace-write','full-access');