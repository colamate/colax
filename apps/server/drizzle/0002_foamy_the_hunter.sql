-- Copyright (c) 2026 Colax. All rights reserved.
-- Author: AI
-- Design By: dbxiao
-- Write By: AI

ALTER TABLE `ai_providers` ADD `model` varchar(128);--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `context_window` int unsigned;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `max_output` int unsigned;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `reasoning` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `priority` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `is_default` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `deleted_at` timestamp;--> statement-breakpoint
CREATE INDEX `ai_providers_owner_default_idx` ON `ai_providers` (`owner_id`,`is_default`);--> statement-breakpoint
CREATE INDEX `hola_sessions_owner_deleted_idx` ON `hola_sessions` (`owner_id`,`deleted_at`);