ALTER TABLE `hola_mcp_servers` ADD `server_name` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `version` text DEFAULT '0.0.0' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `checksum` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `manifest` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `secrets_cipher` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `status` text DEFAULT 'probing' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `status_message` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `tool_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `tools_cache` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `last_probe_at` integer;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `runtime_capabilities` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `installed_at` integer;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `synced_at` integer;--> statement-breakpoint
CREATE INDEX `hola_mcp_servers_owner_server_idx` ON `hola_mcp_servers` (`owner_id`,`server_name`);--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `version` text DEFAULT '0.0.0' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `checksum` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `manifest` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `status` text DEFAULT 'installed' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `status_message` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `runtime_capabilities` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `installed_at` integer;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `synced_at` integer;