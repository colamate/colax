CREATE TABLE `hola_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`scene` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`manifest` text NOT NULL,
	`prompt` text NOT NULL,
	`variables` text NOT NULL,
	`recommended_model` text,
	`asset_refs` text NOT NULL,
	`permission_preset` text,
	`source` text DEFAULT 'builtin' NOT NULL,
	`hub_asset_id` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_templates_owner_scene_name_uq` ON `hola_templates` (`owner_id`,`scene`,`name`);--> statement-breakpoint
CREATE INDEX `hola_templates_owner_scene_idx` ON `hola_templates` (`owner_id`,`scene`);--> statement-breakpoint
CREATE TABLE `hub_asset_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version_id` text NOT NULL,
	`reviewer_id` text NOT NULL,
	`decision` text NOT NULL,
	`comment` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `hub_asset_versions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewer_id`) REFERENCES `admin_managers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_asset_reviews_asset_idx` ON `hub_asset_reviews` (`asset_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `hub_asset_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version` text NOT NULL,
	`manifest` text NOT NULL,
	`checksum` text,
	`changelog` text,
	`published_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_asset_versions_asset_version_uq` ON `hub_asset_versions` (`asset_id`,`version`);--> statement-breakpoint
CREATE TABLE `hub_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`display_name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`tags` text NOT NULL,
	`version` text DEFAULT '1.0.0' NOT NULL,
	`manifest` text NOT NULL,
	`source_url` text,
	`checksum` text,
	`capabilities` text NOT NULL,
	`surface` text DEFAULT 'both' NOT NULL,
	`verification_level` text DEFAULT 'experimental' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`review_note` text,
	`install_count` integer DEFAULT 0 NOT NULL,
	`published_at` integer,
	`author_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_assets_kind_name_uq` ON `hub_assets` (`kind`,`name`);--> statement-breakpoint
CREATE INDEX `hub_assets_status_kind_idx` ON `hub_assets` (`status`,`kind`,`updated_at`);--> statement-breakpoint
CREATE INDEX `hub_assets_author_idx` ON `hub_assets` (`author_id`);--> statement-breakpoint
CREATE TABLE `hub_installations` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`target_kind` text NOT NULL,
	`target_id` text NOT NULL,
	`installed_version` text NOT NULL,
	`synced_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `hub_asset_versions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_installations_owner_asset_uq` ON `hub_installations` (`owner_id`,`asset_id`);--> statement-breakpoint
CREATE INDEX `hub_installations_owner_idx` ON `hub_installations` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `hub_installations_asset_idx` ON `hub_installations` (`asset_id`);--> statement-breakpoint
CREATE TABLE `hub_requirement_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`requirement_id` text NOT NULL,
	`author_id` text NOT NULL,
	`author_role` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_requirement_comments_req_idx` ON `hub_requirement_comments` (`requirement_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `hub_requirement_votes` (
	`requirement_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`requirement_id`, `user_id`),
	FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`module` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`priority` text DEFAULT 'p2' NOT NULL,
	`prd_ref` text,
	`submitter_id` text NOT NULL,
	`assignee_id` text,
	`vote_count` integer DEFAULT 0 NOT NULL,
	`closed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`submitter_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assignee_id`) REFERENCES `admin_managers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `hub_requirements_board_idx` ON `hub_requirements` (`platform`,`status`,`priority`);--> statement-breakpoint
CREATE INDEX `hub_requirements_submitter_idx` ON `hub_requirements` (`submitter_id`);--> statement-breakpoint
CREATE INDEX `hub_requirements_updated_idx` ON `hub_requirements` (`updated_at`);