-- Phase 2: Remove legacy agency lifecycle tables & template-coupling columns
-- Prepared for local/remote D1 execution (do NOT modify historical 0000-0004 migrations)

-- 1. Drop obsolete tables in foreign-key-safe dependency order
DROP TABLE IF EXISTS `deployment_batch_items`;
--> statement-breakpoint
DROP TABLE IF EXISTS `deployment_batches`;
--> statement-breakpoint
DROP TABLE IF EXISTS `tenant_private_documents`;
--> statement-breakpoint
DROP TABLE IF EXISTS `change_request_commits`;
--> statement-breakpoint
DROP TABLE IF EXISTS `change_request_history`;
--> statement-breakpoint
DROP TABLE IF EXISTS `change_requests`;
--> statement-breakpoint
DROP TABLE IF EXISTS `client_requirement_revisions`;
--> statement-breakpoint

-- 2. Remove legacy template-coupling columns from tenants
ALTER TABLE `tenants` DROP COLUMN `template_id`;
--> statement-breakpoint
ALTER TABLE `tenants` DROP COLUMN `template_version`;
--> statement-breakpoint
ALTER TABLE `tenants` DROP COLUMN `theme_id`;
--> statement-breakpoint

-- 3. Remove override_bindings_json and clean obsolete template keys from homepage_json
ALTER TABLE `tenant_settings` DROP COLUMN `override_bindings_json`;
--> statement-breakpoint
UPDATE `tenant_settings`
SET `homepage_json` = json_remove(
  `homepage_json`,
  '$.templateId',
  '$.templateVersion',
  '$.themeId',
  '$.designVariant',
  '$.overrideBindings'
)
WHERE json_valid(`homepage_json`) = 1;
