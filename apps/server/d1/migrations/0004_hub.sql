-- v0.73.0 Hub 平台、官方验证资产与个人场景模版（D1 存量库幂等升级）
CREATE TABLE IF NOT EXISTS `hola_templates` (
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
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hola_templates_owner_scene_name_uq` ON `hola_templates` (`owner_id`,`scene`,`name`);;
CREATE INDEX IF NOT EXISTS `hola_templates_owner_scene_idx` ON `hola_templates` (`owner_id`,`scene`);;
CREATE TABLE IF NOT EXISTS `hub_asset_reviews` (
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
);;
CREATE INDEX IF NOT EXISTS `hub_asset_reviews_asset_idx` ON `hub_asset_reviews` (`asset_id`,`created_at`);;
CREATE TABLE IF NOT EXISTS `hub_asset_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`version` text NOT NULL,
	`manifest` text NOT NULL,
	`checksum` text,
	`changelog` text,
	`published_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `hub_assets`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hub_asset_versions_asset_version_uq` ON `hub_asset_versions` (`asset_id`,`version`);;
CREATE TABLE IF NOT EXISTS `hub_assets` (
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
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hub_assets_kind_name_uq` ON `hub_assets` (`kind`,`name`);;
CREATE INDEX IF NOT EXISTS `hub_assets_status_kind_idx` ON `hub_assets` (`status`,`kind`,`updated_at`);;
CREATE INDEX IF NOT EXISTS `hub_assets_author_idx` ON `hub_assets` (`author_id`);;
CREATE TABLE IF NOT EXISTS `hub_installations` (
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
);;
CREATE UNIQUE INDEX IF NOT EXISTS `hub_installations_owner_asset_uq` ON `hub_installations` (`owner_id`,`asset_id`);;
CREATE INDEX IF NOT EXISTS `hub_installations_owner_idx` ON `hub_installations` (`owner_id`,`updated_at`);;
CREATE INDEX IF NOT EXISTS `hub_installations_asset_idx` ON `hub_installations` (`asset_id`);;
CREATE TABLE IF NOT EXISTS `hub_requirement_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`requirement_id` text NOT NULL,
	`author_id` text NOT NULL,
	`author_role` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE INDEX IF NOT EXISTS `hub_requirement_comments_req_idx` ON `hub_requirement_comments` (`requirement_id`,`created_at`);;
CREATE TABLE IF NOT EXISTS `hub_requirement_votes` (
	`requirement_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`requirement_id`, `user_id`),
	FOREIGN KEY (`requirement_id`) REFERENCES `hub_requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);;
CREATE TABLE IF NOT EXISTS `hub_requirements` (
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
);;
CREATE INDEX IF NOT EXISTS `hub_requirements_board_idx` ON `hub_requirements` (`platform`,`status`,`priority`);;
CREATE INDEX IF NOT EXISTS `hub_requirements_submitter_idx` ON `hub_requirements` (`submitter_id`);;
CREATE INDEX IF NOT EXISTS `hub_requirements_updated_idx` ON `hub_requirements` (`updated_at`);;
CREATE TRIGGER IF NOT EXISTS trg_hub_assets_updated_at AFTER UPDATE ON `hub_assets` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hub_assets` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hub_installations_updated_at AFTER UPDATE ON `hub_installations` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hub_installations` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hub_requirements_updated_at AFTER UPDATE ON `hub_requirements` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hub_requirements` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_hola_templates_updated_at AFTER UPDATE ON `hola_templates` FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE `hola_templates` SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
