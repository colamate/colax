CREATE TABLE `hola_templates` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`scene` enum('dev','work','study','fun') NOT NULL,
	`name` varchar(128) NOT NULL,
	`description` varchar(500) NOT NULL DEFAULT '',
	`manifest` json NOT NULL,
	`prompt` text NOT NULL,
	`variables` json NOT NULL,
	`recommended_model` varchar(128),
	`asset_refs` json NOT NULL,
	`permission_preset` varchar(32),
	`source` enum('builtin','user','hub') NOT NULL DEFAULT 'builtin',
	`hub_asset_id` varchar(36),
	`enabled` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hola_templates_id` PRIMARY KEY(`id`),
	CONSTRAINT `hola_templates_owner_scene_name_uq` UNIQUE(`owner_id`,`scene`,`name`)
);
--> statement-breakpoint
CREATE TABLE `hub_asset_reviews` (
	`id` varchar(36) NOT NULL,
	`asset_id` varchar(36) NOT NULL,
	`version_id` varchar(36) NOT NULL,
	`reviewer_id` varchar(36) NOT NULL,
	`decision` enum('approve','reject') NOT NULL,
	`comment` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hub_asset_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hub_asset_versions` (
	`id` varchar(36) NOT NULL,
	`asset_id` varchar(36) NOT NULL,
	`version` varchar(32) NOT NULL,
	`manifest` json NOT NULL,
	`checksum` varchar(64),
	`changelog` text,
	`published_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hub_asset_versions_id` PRIMARY KEY(`id`),
	CONSTRAINT `hub_asset_versions_asset_version_uq` UNIQUE(`asset_id`,`version`)
);
--> statement-breakpoint
CREATE TABLE `hub_assets` (
	`id` varchar(36) NOT NULL,
	`kind` enum('agent','skill','mcp','template') NOT NULL,
	`name` varchar(128) NOT NULL,
	`display_name` varchar(80) NOT NULL,
	`description` varchar(500) NOT NULL DEFAULT '',
	`category` varchar(32) NOT NULL DEFAULT 'general',
	`tags` json NOT NULL,
	`version` varchar(32) NOT NULL DEFAULT '1.0.0',
	`manifest` json NOT NULL,
	`source_url` text,
	`checksum` varchar(64),
	`capabilities` json NOT NULL,
	`surface` enum('cloud','desktop','both') NOT NULL DEFAULT 'both',
	`verification_level` enum('official','verified','experimental') NOT NULL DEFAULT 'experimental',
	`status` enum('draft','pending_review','published','rejected','deprecated') NOT NULL DEFAULT 'draft',
	`review_note` text,
	`install_count` int NOT NULL DEFAULT 0,
	`published_at` timestamp,
	`author_id` varchar(36) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hub_assets_id` PRIMARY KEY(`id`),
	CONSTRAINT `hub_assets_kind_name_uq` UNIQUE(`kind`,`name`)
);
--> statement-breakpoint
CREATE TABLE `hub_installations` (
	`id` varchar(36) NOT NULL,
	`asset_id` varchar(36) NOT NULL,
	`version_id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`target_kind` varchar(32) NOT NULL,
	`target_id` varchar(36) NOT NULL,
	`installed_version` varchar(32) NOT NULL,
	`synced_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hub_installations_id` PRIMARY KEY(`id`),
	CONSTRAINT `hub_installations_owner_asset_uq` UNIQUE(`owner_id`,`asset_id`)
);
--> statement-breakpoint
CREATE TABLE `hub_requirement_comments` (
	`id` varchar(36) NOT NULL,
	`requirement_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`author_role` enum('user','manager') NOT NULL,
	`body` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hub_requirement_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hub_requirement_votes` (
	`requirement_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `hub_requirement_votes_requirement_id_user_id_pk` PRIMARY KEY(`requirement_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `hub_requirements` (
	`id` varchar(36) NOT NULL,
	`platform` enum('hola','hub') NOT NULL,
	`module` varchar(64) NOT NULL,
	`title` varchar(120) NOT NULL,
	`description` text NOT NULL,
	`status` enum('open','triaged','planned','in_progress','released','declined') NOT NULL DEFAULT 'open',
	`priority` enum('p0','p1','p2','p3') NOT NULL DEFAULT 'p2',
	`prd_ref` varchar(255),
	`submitter_id` varchar(36) NOT NULL,
	`assignee_id` varchar(36),
	`vote_count` int NOT NULL DEFAULT 0,
	`closed_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hub_requirements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `hola_templates` ADD CONSTRAINT `hola_templates_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_asset_reviews` ADD CONSTRAINT `hub_asset_reviews_asset_id_hub_assets_id_fk` FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_asset_reviews` ADD CONSTRAINT `hub_asset_reviews_version_id_hub_asset_versions_id_fk` FOREIGN KEY (`version_id`) REFERENCES `hub_asset_versions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_asset_reviews` ADD CONSTRAINT `hub_asset_reviews_reviewer_id_admin_managers_id_fk` FOREIGN KEY (`reviewer_id`) REFERENCES `admin_managers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_asset_versions` ADD CONSTRAINT `hub_asset_versions_asset_id_hub_assets_id_fk` FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_assets` ADD CONSTRAINT `hub_assets_author_id_core_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_installations` ADD CONSTRAINT `hub_installations_asset_id_hub_assets_id_fk` FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_installations` ADD CONSTRAINT `hub_installations_version_id_hub_asset_versions_id_fk` FOREIGN KEY (`version_id`) REFERENCES `hub_asset_versions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_installations` ADD CONSTRAINT `hub_installations_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_requirement_comments` ADD CONSTRAINT `hub_requirement_comments_requirement_id_hub_requirements_id_fk` FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_requirement_votes` ADD CONSTRAINT `hub_requirement_votes_requirement_id_hub_requirements_id_fk` FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_requirement_votes` ADD CONSTRAINT `hub_requirement_votes_user_id_core_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_requirements` ADD CONSTRAINT `hub_requirements_submitter_id_core_users_id_fk` FOREIGN KEY (`submitter_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hub_requirements` ADD CONSTRAINT `hub_requirements_assignee_id_admin_managers_id_fk` FOREIGN KEY (`assignee_id`) REFERENCES `admin_managers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `hola_templates_owner_scene_idx` ON `hola_templates` (`owner_id`,`scene`);--> statement-breakpoint
CREATE INDEX `hub_asset_reviews_asset_idx` ON `hub_asset_reviews` (`asset_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `hub_assets_status_kind_idx` ON `hub_assets` (`status`,`kind`,`updated_at`);--> statement-breakpoint
CREATE INDEX `hub_assets_author_idx` ON `hub_assets` (`author_id`);--> statement-breakpoint
CREATE INDEX `hub_installations_owner_idx` ON `hub_installations` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `hub_installations_asset_idx` ON `hub_installations` (`asset_id`);--> statement-breakpoint
CREATE INDEX `hub_requirement_comments_req_idx` ON `hub_requirement_comments` (`requirement_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `hub_requirements_board_idx` ON `hub_requirements` (`platform`,`status`,`priority`);--> statement-breakpoint
CREATE INDEX `hub_requirements_submitter_idx` ON `hub_requirements` (`submitter_id`);--> statement-breakpoint
CREATE INDEX `hub_requirements_updated_idx` ON `hub_requirements` (`updated_at`);