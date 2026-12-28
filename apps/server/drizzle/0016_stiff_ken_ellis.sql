UPDATE `hola_mcp_servers` SET `transport` = 'streamable-http' WHERE `transport` IN ('http','sse');--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` MODIFY COLUMN `transport` enum('stdio','streamable-http') NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `server_name` varchar(64);--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `description` varchar(512) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `version` varchar(64) DEFAULT '0.0.0' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `checksum` varchar(64);--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `manifest` json;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `secrets_cipher` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `status` varchar(32) DEFAULT 'probing' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `status_message` text;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `tool_count` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `tools_cache` json;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `last_probe_at` timestamp;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `runtime_capabilities` json;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `installed_at` timestamp;--> statement-breakpoint
ALTER TABLE `hola_mcp_servers` ADD `synced_at` timestamp;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `description` varchar(512) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `version` varchar(64) DEFAULT '0.0.0' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `checksum` varchar(64);--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `manifest` json;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `status` varchar(32) DEFAULT 'installed' NOT NULL;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `status_message` text;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `runtime_capabilities` json;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `installed_at` timestamp;--> statement-breakpoint
ALTER TABLE `hola_skills` ADD `synced_at` timestamp;--> statement-breakpoint
CREATE INDEX `hola_mcp_servers_owner_server_idx` ON `hola_mcp_servers` (`owner_id`,`server_name`);