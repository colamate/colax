CREATE TABLE `core_email_verifications` (
	`id` varchar(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`user_id` varchar(36),
	`purpose` enum('register','change_email') NOT NULL,
	`code_hash` varchar(255) NOT NULL,
	`token_hash` varchar(255) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`consumed_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `core_email_verifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `core_oauth_identities` (
	`id` varchar(36) NOT NULL,
	`provider` enum('google','github') NOT NULL,
	`provider_user_id` varchar(255) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `core_oauth_identities_id` PRIMARY KEY(`id`),
	CONSTRAINT `core_oauth_identities_provider_user_uq` UNIQUE(`provider`,`provider_user_id`),
	CONSTRAINT `core_oauth_identities_provider_owner_uq` UNIQUE(`provider`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `core_oauth_tickets` (
	`id` varchar(36) NOT NULL,
	`token_hash` varchar(255) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`consumed_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `core_oauth_tickets_id` PRIMARY KEY(`id`),
	CONSTRAINT `core_oauth_tickets_hash_uq` UNIQUE(`token_hash`)
);
--> statement-breakpoint
ALTER TABLE `core_users` ADD `github_url` varchar(512);--> statement-breakpoint
ALTER TABLE `core_users` ADD `country` varchar(100);--> statement-breakpoint
ALTER TABLE `core_users` ADD `work_experience` text;--> statement-breakpoint
ALTER TABLE `core_users` ADD `education` text;--> statement-breakpoint
ALTER TABLE `core_users` ADD `bio` text;--> statement-breakpoint
ALTER TABLE `core_email_verifications` ADD CONSTRAINT `core_email_verifications_user_id_core_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `core_oauth_identities` ADD CONSTRAINT `core_oauth_identities_user_id_core_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `core_oauth_tickets` ADD CONSTRAINT `core_oauth_tickets_user_id_core_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `core_email_verifications_email_idx` ON `core_email_verifications` (`email`);--> statement-breakpoint
CREATE INDEX `core_email_verifications_user_idx` ON `core_email_verifications` (`user_id`);