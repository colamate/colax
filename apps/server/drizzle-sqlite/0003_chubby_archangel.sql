CREATE TABLE `core_email_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`user_id` text,
	`purpose` text NOT NULL,
	`code_hash` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`consumed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `core_email_verifications_email_idx` ON `core_email_verifications` (`email`);--> statement-breakpoint
CREATE INDEX `core_email_verifications_user_idx` ON `core_email_verifications` (`user_id`);--> statement-breakpoint
CREATE TABLE `core_oauth_identities` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`provider_user_id` text NOT NULL,
	`user_id` text NOT NULL,
	`email` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `core_oauth_identities_provider_user_uq` ON `core_oauth_identities` (`provider`,`provider_user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `core_oauth_identities_provider_owner_uq` ON `core_oauth_identities` (`provider`,`user_id`);--> statement-breakpoint
CREATE TABLE `core_oauth_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `core_oauth_tickets_hash_uq` ON `core_oauth_tickets` (`token_hash`);--> statement-breakpoint
ALTER TABLE `core_users` ADD `github_url` text;--> statement-breakpoint
ALTER TABLE `core_users` ADD `country` text;--> statement-breakpoint
ALTER TABLE `core_users` ADD `work_experience` text;--> statement-breakpoint
ALTER TABLE `core_users` ADD `education` text;--> statement-breakpoint
ALTER TABLE `core_users` ADD `bio` text;