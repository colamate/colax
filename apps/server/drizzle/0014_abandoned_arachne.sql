CREATE TABLE `operators` (
	`id` varchar(36) NOT NULL,
	`code` varchar(64) NOT NULL,
	`name` varchar(128) NOT NULL,
	`contact_name` varchar(64),
	`contact_email` varchar(254),
	`contact_phone` varchar(32),
	`description` varchar(255),
	`status` enum('active','disabled') NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `operators_id` PRIMARY KEY(`id`),
	CONSTRAINT `operators_code_uq` UNIQUE(`code`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `operator_id` varchar(36);--> statement-breakpoint
CREATE INDEX `operators_status_idx` ON `operators` (`status`);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_operator_id_operators_id_fk` FOREIGN KEY (`operator_id`) REFERENCES `operators`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `users_operator_idx` ON `users` (`operator_id`);