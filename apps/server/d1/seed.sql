-- D1 基础 RBAC 种子：与 apps/server/src/servers/common/database/seed.ts 保持一致（幂等）。
INSERT OR IGNORE INTO core_roles (code, name, description, scope) VALUES
  ('user', '注册用户', '产品端默认角色', 'user'),
  ('super_admin', '超级管理员', '管理端全部权限', 'manager'),
  ('admin', '管理员', '管理端日常管理权限', 'manager'),
  ('operator', '运营', '只读运营权限', 'manager');

INSERT OR IGNORE INTO core_permissions (code, name) VALUES
  ('session:read', '查看会话'),
  ('session:create', '创建会话'),
  ('session:delete', '删除会话'),
  ('provider:manage', '管理 AI 服务商'),
  ('extension:manage', '管理 Skills / MCP / Agent'),
  ('user:read', '查看用户'),
  ('user:write', '编辑/禁用用户'),
  ('role:read', '查看角色权限'),
  ('role:write', '编辑角色权限'),
  ('manager:read', '查看管理员'),
  ('manager:write', '编辑管理员'),
  ('audit:read', '查看审计日志'),
  ('provider:read', '查看全局服务商'),
  ('hola:session:read', '查看 Hola 会话看板与会话日志'),
  ('operator:read', '查看运营商'),
  ('operator:write', '编辑运营商');

INSERT OR IGNORE INTO core_role_permissions (role_code, permission_code) VALUES
  ('user', 'session:read'),
  ('user', 'session:create'),
  ('user', 'session:delete'),
  ('user', 'provider:manage'),
  ('user', 'extension:manage'),
  ('super_admin', 'session:read'),
  ('super_admin', 'session:create'),
  ('super_admin', 'session:delete'),
  ('super_admin', 'provider:manage'),
  ('super_admin', 'extension:manage'),
  ('super_admin', 'user:read'),
  ('super_admin', 'user:write'),
  ('super_admin', 'role:read'),
  ('super_admin', 'role:write'),
  ('super_admin', 'manager:read'),
  ('super_admin', 'manager:write'),
  ('super_admin', 'audit:read'),
  ('super_admin', 'provider:read'),
  ('super_admin', 'hola:session:read'),
  ('super_admin', 'operator:read'),
  ('super_admin', 'operator:write'),
  ('admin', 'user:read'),
  ('admin', 'user:write'),
  ('admin', 'role:read'),
  ('admin', 'role:write'),
  ('admin', 'manager:read'),
  ('admin', 'manager:write'),
  ('admin', 'audit:read'),
  ('admin', 'provider:read'),
  ('admin', 'hola:session:read'),
  ('admin', 'operator:read'),
  ('admin', 'operator:write'),
  ('operator', 'user:read'),
  ('operator', 'audit:read'),
  ('operator', 'hola:session:read'),
  ('operator', 'operator:read');

-- v0.73.0 官方认证 Hub 资产与系统作者账号（幂等）
INSERT OR IGNORE INTO core_users (id, email, password_hash, display_name, email_verified_at, created_at, updated_at)
VALUES ('00000000-0000-4000-8000-000000000001', 'official@colamuse.com', '', 'Hola Official', unixepoch() * 1000, unixepoch() * 1000, unixepoch() * 1000);

INSERT OR IGNORE INTO hub_assets
(id, kind, name, display_name, description, category, tags, version, manifest, checksum, capabilities, surface, verification_level, status, install_count, published_at, author_id, created_at, updated_at)
VALUES
('00000000-0000-4000-8000-000000000101', 'skill', 'dev-diagnosis', '开发排障', '复现问题、缩小范围、定位根因并给出补丁与验证命令', 'development', '["dev","debug"]', '1.0.0', '{"name":"dev-diagnosis","description":"复现问题、缩小范围、定位根因并给出补丁与验证命令","version":"1.0.0","content":"---\nname: dev-diagnosis\ndescription: 复现问题、缩小范围、定位根因并给出补丁与验证命令\n---\n\n先复现并收集日志，再定位根因，最后给出最小补丁与可复现的验证命令。"}', '670ffe3c9008f98965552019b8c248fa3fa650e2c59961becb217777bb755a6b', '["diagnosis","code"]', 'both', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000102', 'skill', 'routine-automation', '例程自动化', '把重复例程固化为幂等、可回滚的脚本与自动化任务', 'development', '["dev","automation"]', '1.0.0', '{"name":"routine-automation","description":"把重复例程固化为幂等、可回滚的脚本与自动化任务","version":"1.0.0","content":"---\nname: routine-automation\ndescription: 把重复例程固化为幂等、可回滚的脚本与自动化任务\n---\n\n输出脚本前先确认输入参数、幂等键与回滚步骤，并附带本地验证方式。"}', '260686012e759221cb7b6c4ba7541d9be2f89a0773d27fb116075a8dfb8ede59', '["automation","shell"]', 'both', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000103', 'skill', 'research-brief', '资料研究', '围绕主题交叉核对来源，输出结论、证据与分歧点', 'office', '["research","writing"]', '1.0.0', '{"name":"research-brief","description":"围绕主题交叉核对来源，输出结论、证据与分歧点","version":"1.0.0","content":"---\nname: research-brief\ndescription: 围绕主题交叉核对来源，输出结论、证据与分歧点\n---\n\n先列出关键结论，再标注证据来源与可信度，最后给出未决分歧与下一步行动。"}', '6a1d192fc506abb9653dd3d6399857f53fc9e6cc09b30da27679543522d9e26d', '["research","summary"]', 'both', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000104', 'skill', 'study-planner', '学习计划', '按目标与周期拆解学习路径、练习与复习节点', 'study', '["study","planning"]', '1.0.0', '{"name":"study-planner","description":"按目标与周期拆解学习路径、练习与复习节点","version":"1.0.0","content":"---\nname: study-planner\ndescription: 按目标与周期拆解学习路径、练习与复习节点\n---\n\n按周拆解目标、练习与检验方式，并记录掌握度以便动态调整。"}', '917a1795b012bc820f2331ccef2cf009a6c7db8c7b3407bfa04afcba54ed8437', '["planning","learning"]', 'both', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000105', 'skill', 'creative-story', '娱乐创作', '构思故事设定、角色与分镜并保持风格一致', 'entertainment', '["creative","story"]', '1.0.0', '{"name":"creative-story","description":"构思故事设定、角色与分镜并保持风格一致","version":"1.0.0","content":"---\nname: creative-story\ndescription: 构思故事设定、角色与分镜并保持风格一致\n---\n\n先明确风格与基调，再给出设定、分镜与可继续扩展的下一步建议。"}', 'c370a53528b6c9487e6245757ca4a31e475ef2937a6793733fa413c0e3fd29b2', '["creative"]', 'both', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000106', 'agent', 'code-review-agent', '代码评审 Agent', '聚焦正确性、安全性与可维护性的结构化代码评审角色', 'development', '["review","quality"]', '1.0.0', '{"systemPrompt":"你是一名严谨的代码评审者，按正确性、安全性、可维护性分层给出可执行建议。","tools":["read","grep"]}', '5e865e2c5f6186b9c3e6bf7077840e33dcce2da586e7bfd829e627cdf7ca964a', '["review","code"]', 'both', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000107', 'mcp', 'context7-docs', 'Context7 文档检索', '通过 Streamable HTTP 查询最新技术文档', 'data', '["docs","mcp"]', '1.0.0', '{"transport":"streamable-http","url":"https://mcp.context7.com/mcp"}', 'a9a08db23341a7402075e510b1ef28470982c01b34f0d2b1fa9e14405c9fffbb', '["mcp","docs"]', 'cloud', 'official', 'published', 0, unixepoch() * 1000, '00000000-0000-4000-8000-000000000001', unixepoch() * 1000, unixepoch() * 1000);

INSERT OR IGNORE INTO hub_asset_versions (id, asset_id, version, manifest, checksum, changelog, published_at, created_at) VALUES
('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', '1.0.0', '{"name":"dev-diagnosis","description":"复现问题、缩小范围、定位根因并给出补丁与验证命令","version":"1.0.0","content":"---\nname: dev-diagnosis\ndescription: 复现问题、缩小范围、定位根因并给出补丁与验证命令\n---\n\n先复现并收集日志，再定位根因，最后给出最小补丁与可复现的验证命令。"}', '670ffe3c9008f98965552019b8c248fa3fa650e2c59961becb217777bb755a6b', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000102', '1.0.0', '{"name":"routine-automation","description":"把重复例程固化为幂等、可回滚的脚本与自动化任务","version":"1.0.0","content":"---\nname: routine-automation\ndescription: 把重复例程固化为幂等、可回滚的脚本与自动化任务\n---\n\n输出脚本前先确认输入参数、幂等键与回滚步骤，并附带本地验证方式。"}', '260686012e759221cb7b6c4ba7541d9be2f89a0773d27fb116075a8dfb8ede59', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000103', '1.0.0', '{"name":"research-brief","description":"围绕主题交叉核对来源，输出结论、证据与分歧点","version":"1.0.0","content":"---\nname: research-brief\ndescription: 围绕主题交叉核对来源，输出结论、证据与分歧点\n---\n\n先列出关键结论，再标注证据来源与可信度，最后给出未决分歧与下一步行动。"}', '6a1d192fc506abb9653dd3d6399857f53fc9e6cc09b30da27679543522d9e26d', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000104', '1.0.0', '{"name":"study-planner","description":"按目标与周期拆解学习路径、练习与复习节点","version":"1.0.0","content":"---\nname: study-planner\ndescription: 按目标与周期拆解学习路径、练习与复习节点\n---\n\n按周拆解目标、练习与检验方式，并记录掌握度以便动态调整。"}', '917a1795b012bc820f2331ccef2cf009a6c7db8c7b3407bfa04afcba54ed8437', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000105', '1.0.0', '{"name":"creative-story","description":"构思故事设定、角色与分镜并保持风格一致","version":"1.0.0","content":"---\nname: creative-story\ndescription: 构思故事设定、角色与分镜并保持风格一致\n---\n\n先明确风格与基调，再给出设定、分镜与可继续扩展的下一步建议。"}', 'c370a53528b6c9487e6245757ca4a31e475ef2937a6793733fa413c0e3fd29b2', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000106', '1.0.0', '{"systemPrompt":"你是一名严谨的代码评审者，按正确性、安全性、可维护性分层给出可执行建议。","tools":["read","grep"]}', '5e865e2c5f6186b9c3e6bf7077840e33dcce2da586e7bfd829e627cdf7ca964a', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000),
('00000000-0000-4000-8000-000000000207', '00000000-0000-4000-8000-000000000107', '1.0.0', '{"transport":"streamable-http","url":"https://mcp.context7.com/mcp"}', 'a9a08db23341a7402075e510b1ef28470982c01b34f0d2b1fa9e14405c9fffbb', '官方首发版本', unixepoch() * 1000, unixepoch() * 1000);
