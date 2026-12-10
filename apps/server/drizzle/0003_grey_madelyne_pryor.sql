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