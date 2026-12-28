-- v0.65.0 Skills / MCP manifest 字段扩展（D1 存量库幂等升级）
ALTER TABLE `hola_skills` ADD `description` text DEFAULT '' NOT NULL;
ALTER TABLE `hola_skills` ADD `version` text DEFAULT '0.0.0' NOT NULL;
ALTER TABLE `hola_skills` ADD `source_url` text;
ALTER TABLE `hola_skills` ADD `checksum` text;
ALTER TABLE `hola_skills` ADD `manifest` text;
ALTER TABLE `hola_skills` ADD `status` text DEFAULT 'installed' NOT NULL;
ALTER TABLE `hola_skills` ADD `status_message` text;
ALTER TABLE `hola_skills` ADD `runtime_capabilities` text;
ALTER TABLE `hola_skills` ADD `installed_at` integer;
ALTER TABLE `hola_skills` ADD `synced_at` integer;

ALTER TABLE `hola_mcp_servers` ADD `server_name` text;
ALTER TABLE `hola_mcp_servers` ADD `description` text DEFAULT '' NOT NULL;
ALTER TABLE `hola_mcp_servers` ADD `version` text DEFAULT '0.0.0' NOT NULL;
ALTER TABLE `hola_mcp_servers` ADD `source_url` text;
ALTER TABLE `hola_mcp_servers` ADD `checksum` text;
ALTER TABLE `hola_mcp_servers` ADD `manifest` text;
ALTER TABLE `hola_mcp_servers` ADD `secrets_cipher` text;
ALTER TABLE `hola_mcp_servers` ADD `status` text DEFAULT 'probing' NOT NULL;
ALTER TABLE `hola_mcp_servers` ADD `status_message` text;
ALTER TABLE `hola_mcp_servers` ADD `tool_count` integer DEFAULT 0 NOT NULL;
ALTER TABLE `hola_mcp_servers` ADD `tools_cache` text;
ALTER TABLE `hola_mcp_servers` ADD `last_probe_at` integer;
ALTER TABLE `hola_mcp_servers` ADD `runtime_capabilities` text;
ALTER TABLE `hola_mcp_servers` ADD `installed_at` integer;
ALTER TABLE `hola_mcp_servers` ADD `synced_at` integer;
UPDATE `hola_mcp_servers` SET `transport` = 'streamable-http' WHERE `transport` IN ('http','sse');
CREATE INDEX IF NOT EXISTS `hola_mcp_servers_owner_server_idx` ON `hola_mcp_servers` (`owner_id`,`server_name`);
