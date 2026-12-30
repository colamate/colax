CREATE TABLE `hola_workspaces` (
	`id` varchar(36) NOT NULL,
	`owner_id` varchar(36) NOT NULL,
	`name` varchar(128) NOT NULL,
	`path` varchar(700) NOT NULL,
	`parent_path` varchar(700),
	`kind` enum('personal','directory','session') NOT NULL DEFAULT 'directory',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hola_workspaces_id` PRIMARY KEY(`id`),
	CONSTRAINT `hola_workspaces_owner_path_uq` UNIQUE(`owner_id`,`path`)
);
--> statement-breakpoint
ALTER TABLE `hola_workspaces` ADD CONSTRAINT `hola_workspaces_owner_id_core_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `core_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `hola_workspaces_owner_parent_idx` ON `hola_workspaces` (`owner_id`,`parent_path`);