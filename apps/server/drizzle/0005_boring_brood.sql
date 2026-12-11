ALTER TABLE `ai_providers` ADD `vendor_id` varchar(64);--> statement-breakpoint
ALTER TABLE `provider_models` ADD `context_window` int unsigned;--> statement-breakpoint
ALTER TABLE `provider_models` ADD `max_output` int unsigned;