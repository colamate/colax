/**
 * @name 0013_tidy_lenny_balinger.sql
 * @description Server drizzle/0013_tidy_lenny_balinger.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `hola_sessions` ADD `pinned` boolean DEFAULT false NOT NULL;