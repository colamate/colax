/**
 * @name 0003_grey_madelyne_pryor.sql
 * @description Server drizzle/0003_grey_madelyne_pryor.sql 的数据库迁移脚本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

CREATE TABLE `provider_models` (
	`id` varchar(36) NOT NULL,
	`provider_id` varchar(36) NOT NULL,
	`model` varchar(128) NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `provider_models_id` PRIMARY KEY(`id`),
	CONSTRAINT `provider_models_provider_model_uq` UNIQUE(`provider_id`,`model`)
);
--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `api_key_env` varchar(128);--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `compat` json;--> statement-breakpoint
ALTER TABLE `provider_models` ADD CONSTRAINT `provider_models_provider_id_ai_providers_id_fk` FOREIGN KEY (`provider_id`) REFERENCES `ai_providers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `provider_models_provider_idx` ON `provider_models` (`provider_id`,`position`);