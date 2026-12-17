ALTER TABLE `hola_sessions` ADD `plan_mode` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `plan_document` text;--> statement-breakpoint
ALTER TABLE `hola_sessions` ADD `plan_status` enum('pending','approved','rejected','dismissed');