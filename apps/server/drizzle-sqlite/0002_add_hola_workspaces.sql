CREATE TABLE `hola_workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`parent_path` text,
	`kind` text DEFAULT 'directory' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hola_workspaces_owner_path_uq` ON `hola_workspaces` (`owner_id`,`path`);--> statement-breakpoint
CREATE INDEX `hola_workspaces_owner_parent_idx` ON `hola_workspaces` (`owner_id`,`parent_path`);