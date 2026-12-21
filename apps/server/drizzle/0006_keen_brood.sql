/**
 * @name 0006_keen_brood.sql
 * @description Server drizzle/0006_keen_brood.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

ALTER TABLE `provider_models` ADD `input_price` decimal(10,4);--> statement-breakpoint
ALTER TABLE `provider_models` ADD `output_price` decimal(10,4);